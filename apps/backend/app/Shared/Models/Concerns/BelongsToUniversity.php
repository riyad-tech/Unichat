<?php

declare(strict_types=1);

namespace App\Shared\Models\Concerns;

use App\Shared\Context\UniversityContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Enforces mandatory university_id tenant scoping on university-owned Eloquent models.
 */
trait BelongsToUniversity
{
    public static function bootBelongsToUniversity(): void
    {
        static::addGlobalScope('university', function (Builder $builder): void {
            /** @var UniversityContext $context */
            $context = app(UniversityContext::class);

            if ($context->hasUniversity()) {
                $builder->where(
                    $builder->getModel()->qualifyColumn('university_id'),
                    $context->requireUniversityId(),
                );
            }
        });

        static::creating(function (Model $model): void {
            if (empty($model->getAttribute('university_id'))) {
                /** @var UniversityContext $context */
                $context = app(UniversityContext::class);

                if ($context->hasUniversity()) {
                    $model->setAttribute('university_id', $context->requireUniversityId());
                }
            }
        });
    }
}
