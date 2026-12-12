<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Authentication\Mail\OtpCodeMail;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Shared\Enums\AccountStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

final class LoginSessionsDevicesAndRecoveryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);
    }

    public function test_login_enforces_account_statuses_and_brute_force_lockout(): void
    {
        $unverified = User::factory()->unverified()->create([
            'email' => 'unverified@example.edu',
            'status' => AccountStatus::PendingEmail->value,
            'password' => 'StrongPass123',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $unverified->email,
            'password' => 'StrongPass123',
        ])->assertForbidden()
            ->assertJson(['error' => ['code' => 'EMAIL_NOT_VERIFIED']]);

        $suspended = User::factory()->create([
            'email' => 'suspended@example.edu',
            'status' => AccountStatus::Suspended->value,
            'password' => 'StrongPass123',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $suspended->email,
            'password' => 'StrongPass123',
        ])->assertForbidden()
            ->assertJson(['error' => ['code' => 'ACCOUNT_SUSPENDED']]);

        $approved = User::factory()->create([
            'email' => 'approved@example.edu',
            'status' => AccountStatus::Approved->value,
            'password' => 'StrongPass123',
        ]);

        // 5 failed attempts trigger lockout on the 6th attempt
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $approved->email,
                'password' => 'WrongPass999',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $approved->email,
            'password' => 'StrongPass123',
        ])->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJson(['error' => ['code' => 'RATE_LIMITED']]);

        $this->assertTrue(
            SecurityLoginLog::query()
                ->where('identifier_attempted', $approved->email)
                ->where('event_type', 'lockout_triggered')
                ->exists(),
        );
    }

    public function test_login_session_device_management_and_logout_workflows(): void
    {
        $user = User::factory()->create([
            'email' => 'sessions@example.edu',
            'status' => AccountStatus::Approved->value,
            'password' => 'StrongPass123',
        ]);

        $loginA = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'StrongPass123',
            'device_name' => 'MacBook Chrome',
            'platform' => 'web',
            'fcm_token' => 'fcm-web-token-001',
        ])->assertOk();

        $tokenA = (string) $loginA->json('data.token');

        $loginB = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'StrongPass123',
            'device_name' => 'Pixel 9 Android',
            'platform' => 'android',
            'fcm_token' => 'fcm-android-token-002',
        ])->assertOk();

        $tokenB = (string) $loginB->json('data.token');

        // Profile & sessions listing
        $this->withToken($tokenA)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', $user->email);

        $sessionsResp = $this->withToken($tokenA)
            ->getJson('/api/v1/auth/sessions')
            ->assertOk();

        $this->assertCount(2, $sessionsResp->json('data'));

        // Register a 3rd push device and list devices
        $deviceResp = $this->withToken($tokenA)
            ->postJson('/api/v1/auth/devices', [
                'platform' => 'ios',
                'fcm_token' => 'fcm-ios-token-003',
                'device_name' => 'iPhone 16',
            ])->assertCreated();

        $deviceId = (string) $deviceResp->json('data.id');

        $this->withToken($tokenA)
            ->getJson('/api/v1/auth/devices')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        // Revoke other sessions (keeps tokenA, revokes tokenB)
        $this->withToken($tokenA)
            ->deleteJson('/api/v1/auth/sessions')
            ->assertOk()
            ->assertJsonPath('data.revoked_count', 1);

        $this->assertDatabaseCount('personal_access_tokens', 1);

        // Revoke device
        $this->withToken($tokenA)
            ->deleteJson("/api/v1/auth/devices/{$deviceId}")
            ->assertOk();

        // Logout-all revokes everything cleanly
        $this->withToken($tokenA)
            ->postJson('/api/v1/auth/logout-all')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertNotEmpty($tokenB);
    }

    public function test_password_reset_and_account_recovery_revoke_tokens_and_update_password(): void
    {
        Mail::fake();

        $user = User::factory()->create([
            'email' => 'recover@example.edu',
            'status' => AccountStatus::Approved->value,
            'password' => 'OldPassword123',
        ]);

        // Create an existing token that must be revoked on reset
        $user->createToken('existing-device');
        $this->assertDatabaseCount('personal_access_tokens', 1);

        $this->postJson('/api/v1/auth/password/forgot', [
            'email' => $user->email,
        ])->assertOk();

        $resetOtp = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $mail) use (&$resetOtp, $user): bool {
            if ($mail->hasTo($user->email) && $mail->purpose === 'password_reset') {
                $resetOtp = $mail->otpCode;

                return true;
            }

            return false;
        });

        $this->assertNotNull($resetOtp);

        $this->postJson('/api/v1/auth/password/reset', [
            'email' => $user->email,
            'otp' => $resetOtp,
            'password' => 'NewPassword456',
            'password_confirmation' => 'NewPassword456',
        ])->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertTrue(Hash::check('NewPassword456', (string) $user->fresh()?->password));

        // Account recovery flow
        $this->postJson('/api/v1/auth/account/recovery/request', [
            'email' => $user->email,
        ])->assertOk();

        $recoveryOtp = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $mail) use (&$recoveryOtp, $user): bool {
            if ($mail->hasTo($user->email) && $mail->purpose === 'account_recovery') {
                $recoveryOtp = $mail->otpCode;

                return true;
            }

            return false;
        });

        $this->postJson('/api/v1/auth/account/recovery/confirm', [
            'email' => $user->email,
            'otp' => $recoveryOtp,
            'password' => 'RecoveredPass789',
            'password_confirmation' => 'RecoveredPass789',
        ])->assertOk();

        $this->assertTrue(Hash::check('RecoveredPass789', (string) $user->fresh()?->password));
        $this->assertDatabaseHas('audit_logs', [
            'actor_user_id' => $user->id,
            'action' => 'auth.account.recovered',
        ]);
    }
}
