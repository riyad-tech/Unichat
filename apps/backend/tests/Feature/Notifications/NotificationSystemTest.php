<?php

declare(strict_types=1);

namespace Tests\Feature\Notifications;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Contracts\FcmClient;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Notifications\Mail\NotificationAlertMail;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class NotificationSystemTest extends TestCase
{
    use RefreshDatabase;

    private University $university;

    private User $adminUser;

    private User $studentUser;

    private UniversityMembership $studentMembership;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->university = University::factory()->create();
        $adminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $this->adminUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->adminUser->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->studentUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $this->studentMembership = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->studentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);
    }

    public function test_multi_channel_delivery_redacts_private_message_content_and_enforces_idempotency(): void
    {
        Mail::fake();
        Event::fake([NotificationCreated::class]);

        $sentPushPayloads = [];
        $fakeFcm = new class($sentPushPayloads) implements FcmClient
        {
            /** @var array<int, array<string, mixed>> */
            public array $sent;

            /** @param array<int, array<string, mixed>> $sent */
            public function __construct(array &$sent)
            {
                $this->sent = &$sent;
            }

            public function send(string $fcmToken, string $platform, array $payload): array
            {
                $this->sent[] = ['token' => $fcmToken, 'platform' => $platform, 'payload' => $payload];

                return [
                    'success' => true,
                    'message_id' => "projects/demo/messages/{$platform}-123",
                    'error' => null,
                    'token_invalid' => false,
                ];
            }
        };
        $this->app->instance(FcmClient::class, $fakeFcm);

        Sanctum::actingAs($this->studentUser);
        $headers = ['X-University-ID' => $this->university->id];

        // Register Android, iOS, and Web push devices
        $this->postJson('/api/v1/notifications/devices', ['platform' => 'android', 'fcm_token' => 'token-android-1', 'device_name' => 'Pixel'])->assertCreated();
        $this->postJson('/api/v1/notifications/devices', ['platform' => 'ios', 'fcm_token' => 'token-ios-1', 'device_name' => 'iPhone'])->assertCreated();
        $this->postJson('/api/v1/notifications/devices', ['platform' => 'web', 'fcm_token' => 'token-web-1', 'device_name' => 'Chrome'])->assertCreated();

        // Enable in-app, push, and email for 'message' category
        $this->withHeaders($headers)->putJson('/api/v1/notifications/preferences', [
            'preferences' => [[
                'category' => 'message',
                'in_app_enabled' => true,
                'push_enabled' => true,
                'email_enabled' => true,
            ]],
        ])->assertOk();

        /** @var NotificationDispatcherService $dispatcher */
        $dispatcher = app(NotificationDispatcherService::class);
        $secretBody = 'TOP_SECRET_PRIVATE_CHAT_CONTENT_9999';

        $first = $dispatcher->dispatch(
            userId: $this->studentUser->id,
            type: NotificationType::NewMessage,
            title: 'Private DM from Alice',
            body: $secretBody,
            universityId: $this->university->id,
            membershipId: $this->studentMembership->id,
            data: ['conversation_id' => '01JH1K3M8A9Z8E5P2Q7R4T6V8W', 'raw_body' => $secretBody],
            idempotencyKey: 'msg-notif-001',
        );

        $this->assertFalse($first['duplicate']);
        $this->assertSame(4, $first['queued_deliveries']); // 3 push devices + 1 email

        // Duplicate dispatch with same idempotency key MUST be ignored
        $second = $dispatcher->dispatch(
            userId: $this->studentUser->id,
            type: NotificationType::NewMessage,
            title: 'Private DM from Alice',
            body: $secretBody,
            universityId: $this->university->id,
            membershipId: $this->studentMembership->id,
            idempotencyKey: 'msg-notif-001',
        );

        $this->assertTrue($second['duplicate']);
        $this->assertSame($first['notification']->id, $second['notification']->id);

        // Verify ALL 3 push platforms received sanitized payloads with ZERO private message content
        $this->assertCount(3, $sentPushPayloads);
        foreach ($sentPushPayloads as $entry) {
            $serialized = json_encode($entry['payload'], JSON_THROW_ON_ERROR);
            $this->assertStringNotContainsString($secretBody, $serialized);
            $this->assertSame('New private message', $entry['payload']['title']);
            $this->assertSame('01JH1K3M8A9Z8E5P2Q7R4T6V8W', $entry['payload']['data']['conversation_id']);
        }

        // Email was sent with sanitized content too
        Mail::assertSent(NotificationAlertMail::class, function (NotificationAlertMail $mail) use ($secretBody): bool {
            return ! str_contains($mail->notificationBody, $secretBody);
        });

        Event::assertDispatched(NotificationCreated::class);

        // All 5 delivery logs (in_app, android_push, ios_push, web_push, email) recorded as sent
        $channelsSent = NotificationDeliveryLog::query()
            ->where('user_notification_id', $first['notification']->id)
            ->where('status', 'sent')
            ->pluck('channel')
            ->sort()
            ->values()
            ->all();
        $this->assertSame(['android_push', 'email', 'in_app', 'ios_push', 'web_push'], $channelsSent);
    }

    public function test_preferences_respected_and_failed_deliveries_retry_while_invalid_tokens_deactivate(): void
    {
        $shouldFail = true;
        $fakeFcm = new class($shouldFail) implements FcmClient
        {
            public bool $shouldFail;

            public function __construct(bool &$shouldFail)
            {
                $this->shouldFail = &$shouldFail;
            }

            public function send(string $fcmToken, string $platform, array $payload): array
            {
                if ($fcmToken === 'dead-token-ios') {
                    return ['success' => false, 'message_id' => null, 'error' => 'UNREGISTERED', 'token_invalid' => true];
                }

                if ($this->shouldFail) {
                    return ['success' => false, 'message_id' => null, 'error' => 'FCM 503 Unavailable', 'token_invalid' => false];
                }

                return ['success' => true, 'message_id' => 'fcm-recovered-ok', 'error' => null, 'token_invalid' => false];
            }
        };
        $this->app->instance(FcmClient::class, $fakeFcm);

        $androidDevice = PushDevice::create([
            'user_id' => $this->studentUser->id,
            'platform' => 'android',
            'fcm_token' => 'healthy-token-android',
            'is_active' => true,
        ]);

        $deadIosDevice = PushDevice::create([
            'user_id' => $this->studentUser->id,
            'platform' => 'ios',
            'fcm_token' => 'dead-token-ios',
            'is_active' => true,
        ]);

        // Disable push for 'assessment' -> zero push delivery logs created
        Sanctum::actingAs($this->studentUser);
        $this->withHeaders(['X-University-ID' => $this->university->id])
            ->putJson('/api/v1/notifications/preferences', [
                'preferences' => [[
                    'category' => 'assessment',
                    'in_app_enabled' => true,
                    'push_enabled' => false,
                    'email_enabled' => false,
                ]],
            ])->assertOk();

        /** @var NotificationDispatcherService $dispatcher */
        $dispatcher = app(NotificationDispatcherService::class);
        $mutedRes = $dispatcher->dispatch(
            userId: $this->studentUser->id,
            type: NotificationType::AssignmentPublished,
            title: 'Assignment 1 Published',
            body: 'Due next week.',
            universityId: $this->university->id,
        );

        $this->assertSame(0, $mutedRes['queued_deliveries']);

        // Dispatch 'quiz_announced' (or 'notice') where push IS enabled -> dead iOS token deactivates, Android fails transiently
        $noticeRes = $dispatcher->dispatch(
            userId: $this->studentUser->id,
            type: NotificationType::NewAcademicNotice,
            title: 'Lab Schedule Changed',
            body: 'Moved to Room AB4-302.',
            universityId: $this->university->id,
        );

        $this->assertFalse((bool) $deadIosDevice->fresh()?->is_active);
        $this->assertTrue((bool) $androidDevice->fresh()?->is_active);

        $androidLog = NotificationDeliveryLog::query()
            ->where('user_notification_id', $noticeRes['notification']->id)
            ->where('channel', 'android_push')
            ->firstOrFail();
        $this->assertSame('retrying', $androidLog->status);

        // FCM recovers -> Admin triggers retry-failed endpoint -> Android delivery succeeds!
        $shouldFail = false;
        Sanctum::actingAs($this->adminUser);
        $this->withHeaders(['X-University-ID' => $this->university->id])
            ->postJson('/api/v1/admin/notifications/retry-failed')
            ->assertOk()
            ->assertJsonPath('data.requeued_count', 1);

        $this->assertSame('sent', $androidLog->fresh()?->status);
        $this->assertSame('fcm-recovered-ok', $androidLog->fresh()?->provider_message_id);
    }

    public function test_notification_center_unread_counts_mark_read_and_university_announcement_broadcast(): void
    {
        $headers = ['X-University-ID' => $this->university->id];

        // Student cannot broadcast university announcements
        Sanctum::actingAs($this->studentUser);
        $this->withHeaders($headers)->postJson('/api/v1/admin/announcements', [
            'title' => 'Unauthorized Announcement',
            'body' => 'Should be forbidden',
        ])->assertForbidden();

        // University Admin broadcasts university-wide announcement
        Sanctum::actingAs($this->adminUser);
        $this->withHeaders($headers)->postJson('/api/v1/admin/announcements', [
            'title' => 'Campus Holiday Tomorrow',
            'body' => 'All classes are suspended due to national holiday.',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'queued');

        // Student sees unread count = 1, reads notification center, marks read & marks all read
        Sanctum::actingAs($this->studentUser);
        $this->withHeaders($headers)->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('data.total_unread', 1)
            ->assertJsonPath('data.by_category.announcement', 1);

        $list = $this->withHeaders($headers)->getJson('/api/v1/notifications?unread_only=1')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $notifId = (string) $list->json('data.0.id');

        $this->postJson("/api/v1/notifications/{$notifId}/read")->assertOk();

        $this->withHeaders($headers)->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('data.total_unread', 0);

        $this->postJson('/api/v1/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('data.marked_read_count', 0);

        $this->getJson('/api/v1/notifications/deliveries')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }
}
