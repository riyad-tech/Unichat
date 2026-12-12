<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageReaction;
use App\Modules\Messaging\Services\MessagingService;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SqlLikeEscaper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class MessageController extends Controller
{
    public function __construct(
        private readonly MessagingService $service,
    ) {}

    public function index(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $perPage = min(
            max(1, (int) $request->integer('per_page', (int) config('unichat.pagination.messages_per_page', 50))),
            (int) config('unichat.pagination.max_per_page', 100),
        );

        // Cursor pagination ordered by ULID DESC (leveraging idx_messages_stream)
        $paginator = Message::query()
            ->with([
                'sender.user:id,name,avatar_file_id',
                'replyTo:id,sender_membership_id,body,message_type',
                'attachments.fileObject:id,original_name,mime_type,size_bytes',
                'reactions:id,message_id,membership_id,emoji',
            ])
            ->withCount('readReceipts')
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->orderByDesc('id')
            ->cursorPaginate($perPage);

        return ApiResponse::paginatedCursor($paginator, null, 'Messages retrieved successfully.');
    }

    public function search(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $validated = $request->validate([
            'q' => ['required', 'string', 'min:1', 'max:200'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $term = SqlLikeEscaper::contains((string) $validated['q']);
        $perPage = (int) ($validated['per_page'] ?? 25);

        $paginator = Message::query()
            ->with(['sender.user:id,name'])
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->where('body', 'like', $term)
            ->orderByDesc('id')
            ->cursorPaginate($perPage);

        return ApiResponse::paginatedCursor($paginator, null, 'Message search completed.');
    }

    public function store(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->with('group')->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:10000'],
            'message_type' => ['nullable', 'string', 'in:text,image,pdf,document,voice,file'],
            'reply_to_message_id' => [
                'nullable',
                'string',
                Rule::exists('messages', 'id')
                    ->where('university_id', $universityId)
                    ->where('conversation_id', $conversation->id),
            ],
            'idempotency_key' => ['nullable', 'string', 'max:64'],
            'caption' => ['nullable', 'string', 'max:500'],
            'metadata_json' => ['nullable', 'array'],
            'metadata_json.duration_seconds' => ['sometimes', 'numeric', 'min:0.1', 'max:600'],
            'attachments' => ['nullable', 'array', 'max:5'],
            'attachments.*' => [
                'file',
                'max:25600',
                'mimes:jpg,jpeg,png,webp,gif,pdf,doc,docx,ppt,pptx,xls,xlsx,txt,csv,zip,mp3,ogg,oga,wav,m4a,webm,aac',
            ],
        ]);

        /** @var list<UploadedFile> $uploadedFiles */
        $uploadedFiles = $request->file('attachments', []);
        if (! is_array($uploadedFiles)) {
            $uploadedFiles = [$uploadedFiles];
        }

        if (($validated['body'] ?? null) === null && $uploadedFiles === []) {
            return ApiResponse::error('VALIDATION_FAILED', 'A message must contain text body or at least one attachment.', 422);
        }

        $resolvedType = (string) ($validated['message_type'] ?? ($uploadedFiles !== [] ? 'file' : 'text'));
        Gate::authorize('sendMessage', [$conversation, $resolvedType]);

        $headerKey = $request->header((string) config('unichat.headers.idempotency_key', 'Idempotency-Key'));
        $result = $this->service->sendMessage(
            conversation: $conversation,
            senderUserId: (string) $request->user()?->id,
            senderMembershipId: (string) $context->membershipId(),
            data: $validated,
            uploadedFiles: $uploadedFiles,
            idempotencyKey: is_string($headerKey) ? $headerKey : null,
        );

        if ($result['duplicate']) {
            return ApiResponse::success($result['message'], 'Duplicate submission detected; returning existing message.');
        }

        return ApiResponse::created($result['message'], 'Message sent successfully.');
    }

    public function update(Request $request, string $conversationId, string $messageId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $message = Message::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversationId)
            ->find($messageId);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found.', 404);
        }

        Gate::authorize('editMessage', $message);

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:10000'],
        ]);

        $updated = $this->service->editMessage($message, (string) $context->membershipId(), (string) $validated['body']);

        return ApiResponse::success($updated, 'Message edited successfully.');
    }

    public function destroy(Request $request, string $conversationId, string $messageId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $message = Message::query()
            ->with('conversation')
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversationId)
            ->find($messageId);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found.', 404);
        }

        Gate::authorize('deleteMessage', $message);

        $this->service->deleteMessage(
            message: $message,
            actorUserId: $request->user()?->id,
            actorMembershipId: $context->membershipId(),
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::success(null, 'Message deleted successfully.');
    }

    public function toggleReaction(Request $request, string $conversationId, string $messageId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->with('group')->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        if ($conversation->type === 'group' && ($conversation->group?->permissions_json['allow_member_reactions'] ?? true) === false) {
            return ApiResponse::error('FORBIDDEN', 'Reactions are disabled for this group.', 403);
        }

        $message = Message::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->find($messageId);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found.', 404);
        }

        $validated = $request->validate([
            'emoji' => ['required', 'string', 'max:16'],
        ]);

        $membershipId = (string) $context->membershipId();
        $existing = MessageReaction::query()
            ->where('university_id', $universityId)
            ->where('message_id', $message->id)
            ->where('membership_id', $membershipId)
            ->where('emoji', (string) $validated['emoji'])
            ->first();

        if ($existing !== null) {
            $existing->delete();

            return ApiResponse::success(['toggled' => 'removed', 'emoji' => $validated['emoji']], 'Reaction removed.');
        }

        $reaction = MessageReaction::create([
            'university_id' => $universityId,
            'message_id' => $message->id,
            'membership_id' => $membershipId,
            'emoji' => (string) $validated['emoji'],
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::created(['toggled' => 'added', 'reaction' => $reaction], 'Reaction added.');
    }

    public function pin(string $conversationId, string $messageId, UniversityContext $context): JsonResponse
    {
        return $this->setPinnedState($conversationId, $messageId, true, $context);
    }

    public function unpin(string $conversationId, string $messageId, UniversityContext $context): JsonResponse
    {
        return $this->setPinnedState($conversationId, $messageId, false, $context);
    }

    private function setPinnedState(string $conversationId, string $messageId, bool $pinned, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->with('group')->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('pinMessage', $conversation);

        $message = Message::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->find($messageId);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found.', 404);
        }

        $message->update(['is_pinned' => $pinned]);

        return ApiResponse::success(
            ['message_id' => $message->id, 'is_pinned' => $pinned],
            $pinned ? 'Message pinned.' : 'Message unpinned.',
        );
    }
}
