<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('email_otps', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->string('email', 255);
            $table->string('purpose', 40); // email_verification | password_reset | account_recovery
            $table->string('otp_hash', 255);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedTinyInteger('max_attempts')->default(5);
            $table->timestamp('expires_at');
            $table->timestamp('resend_available_at');
            $table->timestamp('consumed_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();

            $table->index(['email', 'purpose', 'consumed_at'], 'idx_email_otps_lookup');
            $table->index(['user_id', 'purpose', 'created_at'], 'idx_email_otps_user');
            $table->index('expires_at', 'idx_email_otps_expiry');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('email_otps');
    }
};
