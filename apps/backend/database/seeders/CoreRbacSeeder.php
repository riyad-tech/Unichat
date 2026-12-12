<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Membership\Models\Permission;
use App\Modules\Membership\Models\Role;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

final class CoreRbacSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $permissionsData = [
                // Universities & Governance
                ['slug' => 'universities.manage', 'module' => 'universities', 'name' => 'Manage Universities'],
                ['slug' => 'university.settings.manage', 'module' => 'universities', 'name' => 'Manage University Settings'],
                ['slug' => 'audit_logs.view', 'module' => 'administration', 'name' => 'View Audit Logs'],

                // Departments & Academic
                ['slug' => 'departments.manage', 'module' => 'departments', 'name' => 'Manage Departments & Programs'],
                ['slug' => 'academic.manage', 'module' => 'academic', 'name' => 'Manage Semesters, Courses & Offerings'],
                ['slug' => 'enrollments.manage', 'module' => 'academic', 'name' => 'Manage Course Enrollments'],

                // Memberships & Verification
                ['slug' => 'memberships.verify', 'module' => 'membership', 'name' => 'Verify University Memberships'],
                ['slug' => 'memberships.manage', 'module' => 'membership', 'name' => 'Manage University Memberships & Roles'],

                // Groups & Messaging
                ['slug' => 'groups.create', 'module' => 'groups', 'name' => 'Create Academic Groups'],
                ['slug' => 'groups.manage', 'module' => 'groups', 'name' => 'Manage Academic Groups'],
                ['slug' => 'messages.send', 'module' => 'messaging', 'name' => 'Send Messages'],
                ['slug' => 'messages.pin', 'module' => 'messaging', 'name' => 'Pin Messages'],

                // Notices
                ['slug' => 'notices.publish', 'module' => 'notices', 'name' => 'Publish Academic Notices'],
                ['slug' => 'notices.view', 'module' => 'notices', 'name' => 'View Academic Notices'],

                // Assessments & Calendar
                ['slug' => 'tasks.manage', 'module' => 'assignments', 'name' => 'Create & Grade Assignments/Quizzes/Presentations'],
                ['slug' => 'tasks.submit', 'module' => 'assignments', 'name' => 'Submit Academic Tasks'],
                ['slug' => 'calendar.manage', 'module' => 'calendar', 'name' => 'Manage Academic Calendar Events'],

                // Files & Moderation
                ['slug' => 'files.upload', 'module' => 'files', 'name' => 'Upload Private Files'],
                ['slug' => 'moderation.review', 'module' => 'moderation', 'name' => 'Review Reports & Take Moderation Actions'],
                ['slug' => 'moderation.report', 'module' => 'moderation', 'name' => 'Submit Abuse Reports'],
            ];

            $permissionsBySlug = [];
            foreach ($permissionsData as $item) {
                $permission = Permission::query()->updateOrCreate(
                    ['slug' => $item['slug']],
                    ['module' => $item['module'], 'name' => $item['name']],
                );
                $permissionsBySlug[$item['slug']] = $permission->id;
            }

            $rolesConfig = [
                'super_admin' => [
                    'name' => 'Super Administrator',
                    'scope' => 'system',
                    'permissions' => array_keys($permissionsBySlug),
                ],
                'university_admin' => [
                    'name' => 'University Administrator',
                    'scope' => 'university',
                    'permissions' => [
                        'university.settings.manage',
                        'audit_logs.view',
                        'departments.manage',
                        'academic.manage',
                        'enrollments.manage',
                        'memberships.verify',
                        'memberships.manage',
                        'groups.create',
                        'groups.manage',
                        'messages.send',
                        'messages.pin',
                        'notices.publish',
                        'notices.view',
                        'calendar.manage',
                        'files.upload',
                        'moderation.review',
                        'moderation.report',
                    ],
                ],
                'department_admin' => [
                    'name' => 'Department Administrator',
                    'scope' => 'department',
                    'permissions' => [
                        'departments.manage',
                        'academic.manage',
                        'enrollments.manage',
                        'memberships.verify',
                        'groups.create',
                        'groups.manage',
                        'messages.send',
                        'messages.pin',
                        'notices.publish',
                        'notices.view',
                        'calendar.manage',
                        'files.upload',
                        'moderation.review',
                        'moderation.report',
                    ],
                ],
                'teacher' => [
                    'name' => 'Teacher',
                    'scope' => 'university',
                    'permissions' => [
                        'groups.create',
                        'groups.manage',
                        'messages.send',
                        'messages.pin',
                        'notices.publish',
                        'notices.view',
                        'tasks.manage',
                        'calendar.manage',
                        'files.upload',
                        'moderation.review',
                        'moderation.report',
                    ],
                ],
                'class_representative' => [
                    'name' => 'Class Representative',
                    'scope' => 'university',
                    'permissions' => [
                        'messages.send',
                        'messages.pin',
                        'notices.publish',
                        'notices.view',
                        'tasks.submit',
                        'files.upload',
                        'moderation.report',
                    ],
                ],
                'student' => [
                    'name' => 'Student',
                    'scope' => 'university',
                    'permissions' => [
                        'messages.send',
                        'notices.view',
                        'tasks.submit',
                        'files.upload',
                        'moderation.report',
                    ],
                ],
                'staff' => [
                    'name' => 'Staff',
                    'scope' => 'university',
                    'permissions' => [
                        'messages.send',
                        'notices.view',
                        'files.upload',
                        'moderation.report',
                    ],
                ],
            ];

            foreach ($rolesConfig as $slug => $config) {
                $role = Role::query()->updateOrCreate(
                    ['scope_key' => 'global', 'slug' => $slug],
                    [
                        'university_id' => null,
                        'name' => $config['name'],
                        'scope' => $config['scope'],
                        'is_system' => true,
                    ],
                );

                $permissionIds = array_map(
                    static fn (string $permSlug): string => $permissionsBySlug[$permSlug],
                    $config['permissions'],
                );

                $role->permissions()->sync($permissionIds);
            }
        });
    }
}
