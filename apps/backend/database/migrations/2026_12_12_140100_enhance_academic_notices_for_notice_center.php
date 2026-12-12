<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('academic_notices', function (Blueprint $table) {
            $table->string('notice_type', 40)->default('general_notice')->after('category');
            $table->ulid('course_id')->nullable()->after('author_membership_id');
            $table->ulid('course_offering_id')->nullable()->after('course_id');
            $table->timestamp('deadline_at')->nullable()->after('published_at');
            $table->timestamp('cancelled_at')->nullable()->after('expires_at');
            $table->string('cancellation_reason', 500)->nullable()->after('cancelled_at');

            $table->index(['university_id', 'notice_type', 'status'], 'idx_notices_type_status');
            $table->index(['university_id', 'deadline_at'], 'idx_notices_deadline');
            $table->index(['university_id', 'course_id'], 'idx_notices_course');
        });

        Schema::table('notice_user_states', function (Blueprint $table) {
            $table->boolean('is_completed')->default(false)->after('acknowledged_at');
            $table->timestamp('completed_at')->nullable()->after('is_completed');

            $table->index(['university_id', 'membership_id', 'is_completed'], 'idx_notice_states_completed');
        });
    }

    public function down(): void
    {
        Schema::table('notice_user_states', function (Blueprint $table) {
            $table->dropIndex('idx_notice_states_completed');
            $table->dropColumn(['is_completed', 'completed_at']);
        });

        Schema::table('academic_notices', function (Blueprint $table) {
            $table->dropIndex('idx_notices_type_status');
            $table->dropIndex('idx_notices_deadline');
            $table->dropIndex('idx_notices_course');
            $table->dropColumn([
                'notice_type',
                'course_id',
                'course_offering_id',
                'deadline_at',
                'cancelled_at',
                'cancellation_reason',
            ]);
        });
    }
};
