<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Administration\Models\GlobalSetting;
use Illuminate\Database\Seeder;

final class GlobalSettingSeeder extends Seeder
{
    public function run(): void
    {
        $defaults = [
            [
                'key' => 'default_display_timezone',
                'group' => 'localization',
                'value_json' => ['value' => 'Asia/Dhaka'],
                'description' => 'Default client display timezone while all database storage remains UTC.',
            ],
            [
                'key' => 'allow_student_self_registration',
                'group' => 'registration',
                'value_json' => ['value' => true],
                'description' => 'Allow students to self-register subject to email OTP and university verification.',
            ],
            [
                'key' => 'allow_teacher_self_registration',
                'group' => 'registration',
                'value_json' => ['value' => true],
                'description' => 'Allow teachers to submit applications using official domains (admin approval required).',
            ],
            [
                'key' => 'require_admin_verification',
                'group' => 'security',
                'value_json' => ['value' => true],
                'description' => 'Require university administrator approval before granting institutional privileges.',
            ],
            [
                'key' => 'max_upload_size_mb',
                'group' => 'storage',
                'value_json' => ['value' => 25],
                'description' => 'Default maximum private file upload size in megabytes.',
            ],
            [
                'key' => 'maintenance_mode',
                'group' => 'system',
                'value_json' => ['value' => false],
                'description' => 'Platform-wide maintenance flag.',
            ],
        ];

        foreach ($defaults as $setting) {
            GlobalSetting::query()->firstOrCreate(
                ['key' => $setting['key']],
                $setting,
            );
        }
    }
}
