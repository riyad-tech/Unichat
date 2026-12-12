<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<University>
 */
class UniversityFactory extends Factory
{
    protected $model = University::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $code = strtoupper(fake()->unique()->lexify('UNI???'));
        $name = fake()->company().' University';

        return [
            'code' => $code,
            'slug' => Str::slug($name.'-'.$code),
            'name' => $name,
            'short_name' => $code,
            'primary_domain' => strtolower($code).'.edu.bd',
            'student_id_pattern' => '^[0-9]{3}-[0-9]{2}-[0-9]{4}$',
            'default_timezone' => 'Asia/Dhaka',
            'branding_json' => ['primary_color' => '#1D4ED8'],
            'settings_json' => ['allow_self_registration' => true],
            'is_active' => true,
        ];
    }
}
