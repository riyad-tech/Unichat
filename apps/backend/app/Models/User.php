<?php

declare(strict_types=1);

namespace App\Models;

use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Calendar\Models\PersonalEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasUlids, Notifiable, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'name',
        'email',
        'phone',
        'avatar_file_id',
        'preferred_timezone',
        'status',
        'email_verified_at',
        'last_login_at',
        'password',
    ];

    /** @var list<string> */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_super_admin' => 'boolean',
            'password' => 'hashed',
        ];
    }

    /** @return HasMany<UniversityMembership, $this> */
    public function memberships(): HasMany
    {
        return $this->hasMany(UniversityMembership::class, 'user_id');
    }

    /** @return BelongsToMany<University, $this> */
    public function universities(): BelongsToMany
    {
        return $this->belongsToMany(University::class, 'university_memberships', 'user_id', 'university_id')
            ->withPivot(['id', 'primary_role_id', 'status', 'institutional_email', 'verified_at'])
            ->withTimestamps();
    }

    /** @return HasMany<PersonalEvent, $this> */
    public function personalEvents(): HasMany
    {
        return $this->hasMany(PersonalEvent::class, 'user_id');
    }

    /** @return HasMany<Reminder, $this> */
    public function reminders(): HasMany
    {
        return $this->hasMany(Reminder::class, 'user_id');
    }

    /** @return HasMany<UserNotification, $this> */
    public function userNotifications(): HasMany
    {
        return $this->hasMany(UserNotification::class, 'user_id');
    }

    /** @return HasMany<NotificationPreference, $this> */
    public function notificationPreferences(): HasMany
    {
        return $this->hasMany(NotificationPreference::class, 'user_id');
    }

    /** @return HasMany<PushDevice, $this> */
    public function pushDevices(): HasMany
    {
        return $this->hasMany(PushDevice::class, 'user_id');
    }

    /** @return HasMany<SecurityLoginLog, $this> */
    public function securityLoginLogs(): HasMany
    {
        return $this->hasMany(SecurityLoginLog::class, 'user_id');
    }
}
