<?php

declare(strict_types=1);

use App\Modules\Calendar\Jobs\DispatchDueRemindersJob;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('unichat:dispatch-reminders', function (): void {
    DispatchDueRemindersJob::dispatchSync();
    $this->info('Due UTC reminders processed.');
})->purpose('Dispatch all due UTC academic and personal reminders');

Artisan::command('unichat:retry-failed-notifications', function (NotificationDispatcherService $dispatcher): void {
    $count = $dispatcher->retryFailedDeliveries();
    $this->info("Re-queued {$count} failed notification deliveries.");
})->purpose('Retry failed push and email notification deliveries');

// Runs every minute in UTC with overlap protection so duplicate reminders are never dispatched
Schedule::job(new DispatchDueRemindersJob)
    ->everyMinute()
    ->withoutOverlapping();
