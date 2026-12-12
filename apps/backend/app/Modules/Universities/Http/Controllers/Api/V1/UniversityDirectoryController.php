<?php

declare(strict_types=1);

namespace App\Modules\Universities\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Departments\Models\Department;
use App\Modules\Universities\Models\University;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;

final class UniversityDirectoryController extends Controller
{
    public function index(): JsonResponse
    {
        $universities = University::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'code', 'slug', 'name', 'short_name', 'default_timezone', 'student_id_pattern']);

        return ApiResponse::success($universities, 'Active universities retrieved successfully.');
    }

    public function academicCatalog(string $universityId): JsonResponse
    {
        $university = University::query()
            ->where('id', $universityId)
            ->where('is_active', true)
            ->first(['id', 'code', 'slug', 'name', 'short_name', 'student_id_pattern']);

        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        $departments = Department::query()
            ->withoutGlobalScope('university')
            ->with(['programs' => static function ($q): void {
                $q->withoutGlobalScope('university')
                    ->where('is_active', true)
                    ->orderBy('name')
                    ->select(['id', 'university_id', 'department_id', 'code', 'name', 'degree_level', 'duration_years']);
            }])
            ->where('university_id', $university->id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'university_id', 'code', 'name', 'short_name']);

        return ApiResponse::success([
            'university' => $university,
            'departments' => $departments,
        ], 'University academic catalog retrieved successfully.');
    }
}
