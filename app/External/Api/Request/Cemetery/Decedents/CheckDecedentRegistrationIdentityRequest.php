<?php

namespace App\External\Api\Request\Cemetery\Decedents;

use Illuminate\Foundation\Http\FormRequest;

class CheckDecedentRegistrationIdentityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() && $this->user()->municipal_id === app('municipal_id');
    }

    public function rules(): array
    {
        return [
            'name_kind' => ['required', 'in:legal_name,memorial_name'],
            'first_name' => ['required_if:name_kind,legal_name', 'nullable', 'string', 'max:100'],
            'last_name' => ['required_if:name_kind,legal_name', 'nullable', 'string', 'max:100'],
            'memorial_name' => ['required_if:name_kind,memorial_name', 'nullable', 'string', 'max:255'],
            'date_of_birth' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'date_of_death' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today', ...($this->filled('date_of_birth') ? ['after_or_equal:date_of_birth'] : [])],
        ];
    }
}
