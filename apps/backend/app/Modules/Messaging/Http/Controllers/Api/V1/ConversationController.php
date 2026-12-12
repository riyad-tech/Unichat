<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Files\Models\FileObject;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Services\MessagingService;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SafeFilename;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ConversationController extends Controller
{
    public function __construct(
        private readonly MessagingService $service,
    ) {}

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::success([], 'No university membership context bound.');
        }

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $paginator = ConversationParticipant::query()
            ->with([
                'conversation.group:id,name,type,slug,avatar_file_id,is_read_only,member_count',
                'conversation.lastMessage.sender.user:id,name',
                'conversation.participants.membership.user:id,name,avatar_file_id',
            ])
            ->where('university_id', $universityId)
            ->where('membership_id', $membershipId)
            ->where('is_archived', $request->boolean('archived', false))
            ->orderByDesc('is_pinned')
            ->latest('updated_at')
            ->paginate($perPage);

        $items = collect($paginator->items())->map(static fn (ConversationParticipant $p): array => [
            'conversation_id' => $p->conversation_id,
            'type' => $p->conversation?->type,
            'group' => $p->conversation?->group,
            'participants' => $p->conversation?->participants?->map(static fn (ConversationParticipant $cp): array => [
                'membership_id' => $cp->membership_id,
                'name' => $cp->membership?->user?->name,
                'avatar_file_id' => $cp->membership?->user?->avatar_file_id,
            ])->values()->all() ?? [],
            'unread_count' => $p->unread_count,
            'is_muted' => $p->is_muted,
            'is_pinned' => $p->is_pinned,
            'last_read_message_id' => $p->last_read_message_id,
            'last_message' => $p->conversation?->lastMessage?->only(['id', 'message_type', 'body', 'sender_membership_id', 'created_at']),
            'last_message_at' => $p->conversation?->last_message_at?->utc()->toIso8601ZuluString(),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Conversations retrieved successfully.');
    }

    public function startDirect(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required to start a direct chat.', 403);
        }

        $validated = $request->validate([
            'target_membership_id' => [
                'required',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
        ]);

        $targetId = (string) $validated['target_membership_id'];
        if ($targetId === $membershipId) {
            return ApiResponse::error('VALIDATION_FAILED', 'You cannot create a direct chat with yourself.', 422);
        }

        $conversation = $this->service->findOrCreateDirectConversation($universityId, $membershipId, $targetId);

        return ApiResponse::created($conversation, 'Direct conversation ready.');
    }

    public function show(string $conversationId, UniversityContext $context): JsonResponse
    {
        $conversation = Conversation::query()
            ->with(['group', 'participants.membership.user:id,name,avatar_file_id', 'lastMessage'])
            ->where('university_id', $context->requireUniversityId())
            ->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        return ApiResponse::success($conversation, 'Conversation retrieved successfully.');
    }

    public function markRead(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $validated = $request->validate([
            'message_id' => ['required', 'string'],
        ]);

        $message = Message::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->find((string) $validated['message_id']);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found in this conversation.', 404);
        }

        $this->service->markAsRead($conversation, $message, (string) $context->membershipId());

        return ApiResponse::success([
            'conversation_id' => $conversation->id,
            'last_read_message_id' => $message->id,
            'unread_count' => 0,
        ], 'Conversation marked as read.');
    }

    public function pinnedMessages(string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $pinned = Message::query()
            ->with(['sender.user:id,name', 'attachments.fileObject:id,original_name,mime_type,size_bytes'])
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->where('is_pinned', true)
            ->orderByDesc('id')
            ->get();

        return ApiResponse::success($pinned, 'Pinned messages retrieved successfully.');
    }

    public function downloadAttachment(string $conversationId, string $fileObjectId, UniversityContext $context): StreamedResponse|JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $attachmentExists = MessageAttachment::query()
            ->where('university_id', $universityId)
            ->where('file_object_id', $fileObjectId)
            ->whereHas('message', fn ($q) => $q->where('conversation_id', $conversation->id))
            ->exists();

        if (! $attachmentExists) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Attachment not found in this conversation.', 404);
        }

        $file = FileObject::query()->where('university_id', $universityId)->find($fileObjectId);
        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Attachment file not found.', 404);
        }

        return Storage::disk($file->disk)->download($file->storage_key, SafeFilename::sanitize($file->original_name, 'chat-attachment'), [
            'Content-Type' => $file->mime_type,
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
