<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('file_objects', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->foreignUlid('uploaded_by_user_id')->constrained('users')->restrictOnDelete();
            $table->string('disk', 32)->default('s3');
            $table->string('storage_key', 512)->unique();
            $table->string('original_name', 255);
            $table->string('mime_type', 120);
            $table->unsignedBigInteger('size_bytes');
            $table->char('checksum_sha256', 64)->index();
            $table->string('visibility', 30)->default('private');
            $table->string('scan_status', 30)->default('pending');
            $table->json('metadata_json')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_file_objects_univ_id');
            $table->index(['university_id', 'uploaded_by_user_id'], 'idx_files_univ_uploader');
            $table->index(['university_id', 'scan_status'], 'idx_files_univ_scan');
        });

        Schema::create('file_access_permissions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('file_object_id')->constrained('file_objects')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->string('grantee_type', 40);
            $table->ulid('grantee_id');
            $table->string('access_level', 30)->default('download');
            $table->foreignUlid('granted_by_user_id')->constrained('users')->restrictOnDelete();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();

            $table->unique(['file_object_id', 'grantee_type', 'grantee_id'], 'uq_file_access_unique');
            $table->index(['university_id', 'grantee_type', 'grantee_id'], 'idx_file_access_grantee');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('file_access_permissions');
        Schema::dropIfExists('file_objects');
    }
};
