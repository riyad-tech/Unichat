<?php

declare(strict_types=1);

namespace App\Shared\Enums;

enum UniversityRole: string
{
    case UniversityAdmin = 'university_admin';
    case DepartmentAdmin = 'department_admin';
    case Teacher = 'teacher';
    case ClassRepresentative = 'class_representative';
    case Student = 'student';
    case Staff = 'staff';
}
