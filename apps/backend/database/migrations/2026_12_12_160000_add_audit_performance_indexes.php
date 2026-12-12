<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->index(['user_id', 'university_id', 'read_at', 'category'], 'idx_notif_user_univ_unread_cat');
        });

        Schema::table('academic_notices', function (Blueprint $table): void {
            $table->index(['university_id', 'author_membership_id', 'published_at'], 'idx_notices_univ_author_pub');
        });

        Schema::table('notice_user_states', function (Blueprint $table): void {
            $table->index(['university_id', 'notice_id'], 'idx_notice_states_univ_notice');
        });

        Schema::table('moderation_reports', function (Blueprint $table): void {
            $table->index(['status', 'created_at'], 'idx_mod_reports_global_status');
        });
    }

    public function down(): void
    {
        Schema::table('moderation_reports', function (Blueprint $table): void {
            $table->dropIndex('idx_mod_reports_global_status');
        });

        Schema::table('notice_user_states', function (Blueprint $table): void {
            $table->dropIndex('idx_notice_states_univ_notice');
        });

        Schema::table('academic_notices', function (Blueprint $table): void {
            $table->dropIndex('idx_notices_univ_author_pub');
        });

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->dropIndex('idx_notif_user_univ_unread_cat');
        });
    }
};
