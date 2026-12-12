<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CalendarEventUserState extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'calendar_event_id',
        'membership_id',
        'is_completed',
        'completed_at',
        'is_saved',
        'saved_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_completed' => 'boolean',
            'completed_at' => 'datetime',
            'is_saved' => 'boolean',
            'saved_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<AcademicCalendarEvent, $this> */
    public function calendarEvent(): BelongsTo
    {
        return $this->belongsTo(AcademicCalendarEvent::class, 'calendar_event_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }
}
