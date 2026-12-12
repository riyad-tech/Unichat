<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Http\Requests;

use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Universities\Models\University;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Validator;

final class RegisterStudentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $maxKb = (int) config('unichat.auth.max_id_card_kb', 5120);

        return [
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'email' => ['required', 'string', 'email:rfc', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'min:7', 'max:30'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->numbers()],
            'university_id' => ['required', 'string', 'exists:universities,id'],
            'department_id' => ['required', 'string'],
            'program_id' => ['required', 'string'],
            'batch' => ['required', 'string', 'max:32'],
            'student_id' => ['required', 'string', 'max:64'],
            'section_code' => ['nullable', 'string', 'max:32'],
            'preferred_timezone' => ['nullable', 'timezone'],
            'id_card' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', "max:{$maxKb}"],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $universityId = (string) $this->input('university_id');
            $university = University::query()
                ->where('id', $universityId)
                ->where('is_active', true)
                ->first();

            if ($university === null) {
                $validator->errors()->add('university_id', 'The selected university is not active.');

                return;
            }

            $departmentExists = Department::query()
                ->withoutGlobalScope('university')
                ->where('university_id', $university->id)
                ->where('id', (string) $this->input('department_id'))
                ->where('is_active', true)
                ->exists();

            if (! $departmentExists) {
                $validator->errors()->add('department_id', 'The selected department does not belong to the chosen university.');
            }

            $programExists = AcademicProgram::query()
                ->withoutGlobalScope('university')
                ->where('university_id', $university->id)
                ->where('department_id', (string) $this->input('department_id'))
                ->where('id', (string) $this->input('program_id'))
                ->where('is_active', true)
                ->exists();

            if (! $programExists) {
                $validator->errors()->add('program_id', 'The selected program does not belong to the chosen department.');
            }

            $studentId = trim((string) $this->input('student_id'));
            if (is_string($university->student_id_pattern) && $university->student_id_pattern !== '') {
                $pattern = '/'.str_replace('/', '\/', $university->student_id_pattern).'/';
                if (@preg_match($pattern, $studentId) !== 1) {
                    $validator->errors()->add('student_id', 'The student ID format is invalid for the selected university.');
                }
            }

            $duplicateStudentId = StudentProfile::query()
                ->withoutGlobalScope('university')
                ->where('university_id', $university->id)
                ->where('student_id', $studentId)
                ->exists();

            if ($duplicateStudentId) {
                $validator->errors()->add('student_id', 'This student ID is already registered in the selected university.');
            }
        });
    }
}
