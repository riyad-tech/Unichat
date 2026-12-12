<?php

declare(strict_types=1);

namespace Database\Seeders;

use Database\Seeders\Demo\DiuDemoSeeder;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            CoreRbacSeeder::class,
            GlobalSettingSeeder::class,
        ]);

        if (app()->environment(['local', 'testing']) && (bool) env('UNICHAT_SEED_DEMO', true)) {
            $this->call([
                DiuDemoSeeder::class,
            ]);
        }
    }
}
