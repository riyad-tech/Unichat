<?php

declare(strict_types=1);

namespace App\Shared\Support;

/**
 * Sanitizes original upload filenames before emitting Content-Disposition download headers,
 * preventing header injection (CR/LF), quotes, and path-traversal characters.
 */
final class SafeFilename
{
    public static function sanitize(?string $originalName, string $fallback = 'download'): string
    {
        $base = basename(str_replace(['\\', "\0", "\r", "\n"], '/', (string) $originalName));
        $clean = preg_replace('/[^A-Za-z0-9._ -]+/', '_', $base) ?? '';
        $clean = trim($clean, " .\t");

        return $clean !== '' ? substr($clean, 0, 180) : $fallback;
    }
}
