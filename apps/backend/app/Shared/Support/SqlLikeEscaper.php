<?php

declare(strict_types=1);

namespace App\Shared\Support;

/**
 * Escapes SQL LIKE metacharacters (%, _, \) so user-supplied search strings
 * cannot trigger unintended wildcard matching or full-table LIKE abuse.
 */
final class SqlLikeEscaper
{
    public static function escape(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($value));
    }

    public static function contains(string $value): string
    {
        return '%'.self::escape($value).'%';
    }
}
