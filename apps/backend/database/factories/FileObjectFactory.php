<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\User;
use App\Modules\Files\Models\FileObject;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<FileObject>
 */
class FileObjectFactory extends Factory
{
    protected $model = FileObject::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $filename = fake()->slug(2).'.pdf';

        return [
            'university_id' => University::factory(),
            'uploaded_by_user_id' => User::factory(),
            'disk' => 's3',
            'storage_key' => 'universities/demo/files/'.Str::ulid().'.pdf',
            'original_name' => $filename,
            'mime_type' => 'application/pdf',
            'size_bytes' => fake()->numberBetween(10240, 2097152),
            'checksum_sha256' => hash('sha256', Str::random(32)),
            'visibility' => 'private',
            'scan_status' => 'clean',
        ];
    }
}
