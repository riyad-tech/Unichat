<?php

declare(strict_types=1);

namespace App\Shared\Enums;

enum AccountStatus: string
{
    case PendingEmail = 'pending_email';
    case PendingVerification = 'pending_verification';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Suspended = 'suspended';
}
