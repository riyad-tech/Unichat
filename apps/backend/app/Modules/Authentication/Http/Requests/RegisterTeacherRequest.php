<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Http\Requests;

use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Universities\Models\University;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Validator;

final class RegisterTeacherRequest extends FormRequest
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
            'phone' => ['nullable', 'string', 'min:7', 'max:30'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->numbers()],
            'university_id' => ['required', 'string', 'exists:universities,id'],
            'employee_id' => ['required', 'string', 'max:64'],
            'department_id' => ['required', 'string'],
            'designation' => ['required', 'string', 'max:100'],
            'office_room' => ['nullable', 'string', 'max:60'],
            'specialization' => ['nullable', 'string', 'max:200'],
            'employment_type' => ['nullable', 'string', 'in:full_time,part_time,visiting'],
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

            $university = University::query()
                ->with('domains')
                ->where('id', (string) $this->input('university_id'))
                ->where('is_active', true)
                ->first();

            if ($university === null) {
                $validator->errors()->add('university_id', 'The selected university is not active.');

                return;
            }

            // Require an official university email matching verified domains or primary_domain if configured
            $allowedDomains = $university->domains
                ->where('is_verified', true)
                ->pluck('domain')
                ->map(static fn (string $d): string => strtolower($d))
                ->all();

            if (is_string($university->primary_domain) && $university->primary_domain !== '') {
                $allowedDomains[] = strtolower($university->primary_domain);
            }
            $allowedDomains = array_values(array_unique($allowedDomains));

            if ($allowedDomains !== []) {
                $email = strtolower(trim((string) $this->input('email')));
                $emailDomain = substr(strrchr($email, '@') ?: '', 1);
                if (! in_array($emailDomain, $allowedDomains, true)) {
                    $validator->errors()->add('email', 'Teachers must register using an official university email domain.');
                }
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

            $employeeId = trim((string) $this->input('employee_id'));
            $duplicateEmployee = TeacherProfile::query()
                ->withoutGlobalScope('university')
                ->where('university_id', $university->id)
                ->where('employee_id', $employeeId)
                ->exists();

            if ($duplicateEmployee) {
                $validator->errors()->add('employee_id', 'This employee ID is already registered in the selected university.');
            }
        });
    }
}
