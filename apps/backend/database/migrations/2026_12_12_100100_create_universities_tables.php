<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('universities', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('code', 32)->unique();
            $table->string('slug', 100)->unique();
            $table->string('name', 200);
            $table->string('short_name', 60)->nullable();
            $table->string('primary_domain', 150)->nullable()->index();
            $table->string('student_id_pattern', 150)->nullable();
            $table->string('default_timezone', 64)->default('Asia/Dhaka');
            $table->json('branding_json')->nullable();
            $table->json('settings_json')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('university_domains', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('domain', 150)->unique();
            $table->string('allowed_role_hint', 30)->default('any');
            $table->boolean('is_verified')->default(false);
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();

            $table->index(['university_id', 'is_verified']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('university_domains');
        Schema::dropIfExists('universities');
    }
};
