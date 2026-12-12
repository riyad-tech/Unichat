<?php

declare(strict_types=1);

use App\Modules\Calendar\Http\Controllers\Api\V1\AcademicCalendarEventController;
use App\Modules\Calendar\Http\Controllers\Api\V1\PersonalEventAndReminderController;
use App\Modules\Calendar\Http\Controllers\Api\V1\PlannerController;
use Illuminate\Support\Facades\Route;

Route::prefix('calendar')
    ->name('calendar.')
    ->middleware(['auth:sanctum', 'not_suspended', 'university.context'])
    ->group(static function (): void {
        // Unified Calendar Views (Monthly, Weekly, Daily, Agenda), Tasks & Conflict Detection
        Route::get('/view', [PlannerController::class, 'view'])->name('view');
        Route::get('/tasks', [PlannerController::class, 'tasks'])->name('tasks');
        Route::get('/conflicts', [PlannerController::class, 'conflicts'])->name('conflicts');

        // Academic Calendar Events
        Route::get('/events', [AcademicCalendarEventController::class, 'index'])->name('events.index');
        Route::post('/events', [AcademicCalendarEventController::class, 'store'])->name('events.store');
        Route::patch('/events/{eventId}', [AcademicCalendarEventController::class, 'update'])->name('events.update');
        Route::delete('/events/{eventId}', [AcademicCalendarEventController::class, 'destroy'])->name('events.destroy');
        Route::post('/events/{eventId}/complete', [AcademicCalendarEventController::class, 'toggleComplete'])->name('events.complete');
        Route::post('/events/{eventId}/save', [AcademicCalendarEventController::class, 'toggleSave'])->name('events.save');

        // Personal Events & Reminders
        Route::get('/personal-events', [PersonalEventAndReminderController::class, 'indexPersonalEvents'])->name('personal.index');
        Route::post('/personal-events', [PersonalEventAndReminderController::class, 'storePersonalEvent'])->name('personal.store');
        Route::patch('/personal-events/{eventId}', [PersonalEventAndReminderController::class, 'updatePersonalEvent'])->name('personal.update');
        Route::delete('/personal-events/{eventId}', [PersonalEventAndReminderController::class, 'destroyPersonalEvent'])->name('personal.destroy');

        Route::get('/reminders', [PersonalEventAndReminderController::class, 'indexReminders'])->name('reminders.index');
        Route::post('/reminders', [PersonalEventAndReminderController::class, 'storeReminder'])->name('reminders.store');
        Route::patch('/reminders/{reminderId}', [PersonalEventAndReminderController::class, 'updateReminder'])->name('reminders.update');
        Route::delete('/reminders/{reminderId}', [PersonalEventAndReminderController::class, 'destroyReminder'])->name('reminders.destroy');

        Route::get('/reminder-preferences', [PersonalEventAndReminderController::class, 'getReminderPreferences'])->name('preferences.show');
        Route::put('/reminder-preferences', [PersonalEventAndReminderController::class, 'updateReminderPreferences'])->name('preferences.update');
    });
