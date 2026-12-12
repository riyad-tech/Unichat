<?php

declare(strict_types=1);

namespace Tests\Unit\Shared;

use App\Shared\Context\UniversityContext;
use App\Shared\Enums\UniversityRole;
use LogicException;
use PHPUnit\Framework\TestCase;

final class UniversityContextTest extends TestCase
{
    public function test_context_starts_empty_and_throws_when_required(): void
    {
        $context = new UniversityContext;

        $this->assertFalse($context->hasUniversity());
        $this->assertNull($context->universityId());

        $this->expectException(LogicException::class);
        $context->requireUniversityId();
    }

    public function test_context_stores_and_resets_university_state(): void
    {
        $context = new UniversityContext;
        $context->set('01JH1K3M8A9Z8E5P2Q7R4T6V8W', '01JH1K3M8A9Z8E5P2Q7R4T6V99', UniversityRole::Teacher);

        $this->assertTrue($context->hasUniversity());
        $this->assertSame('01JH1K3M8A9Z8E5P2Q7R4T6V8W', $context->requireUniversityId());
        $this->assertSame('01JH1K3M8A9Z8E5P2Q7R4T6V99', $context->membershipId());
        $this->assertSame(UniversityRole::Teacher, $context->role());

        $context->reset();

        $this->assertFalse($context->hasUniversity());
        $this->assertNull($context->membershipId());
        $this->assertNull($context->role());
    }
}
