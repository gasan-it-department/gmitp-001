<?php

namespace App\External\Api\Request\Establishment;

use App\Core\Establishment\Enums\EstablishmentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveEstablishmentRequest extends FormRequest
{
    public function rules(): array
    {
        $presence = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'municipal_id' => ['missing'],
            'is_published' => ['missing'],
            'type' => [$presence, 'required', Rule::enum(EstablishmentType::class)],
            'name' => [$presence, 'required', 'string', 'max:255'],
            'owner_name' => ['nullable', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:20000'],
            'barangay_name' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'contact_number' => ['nullable', 'string', 'max:50'],
            'landline' => ['nullable', 'string', 'max:50'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'website_url' => ['nullable', 'url:http,https', 'max:2048'],
            'facebook_url' => ['nullable', 'url:http,https', 'max:2048'],
            'booking_url' => ['nullable', 'url:http,https', 'max:2048'],
            'meta' => ['nullable', 'array:amenities,overnight,day_use'],
            'meta.amenities' => ['array', 'list', 'max:50'],
            'meta.amenities.*' => ['required', 'string', 'distinct', 'max:100'],
            'meta.overnight' => ['array:check_in_time,check_out_time'],
            'meta.overnight.check_in_time' => ['date_format:H:i'],
            'meta.overnight.check_out_time' => ['date_format:H:i'],
            'meta.day_use' => ['array:opening_time,closing_time,entrance_fee'],
            'meta.day_use.opening_time' => ['date_format:H:i'],
            'meta.day_use.closing_time' => ['date_format:H:i'],
            'meta.day_use.entrance_fee' => ['numeric', 'min:0'],
            'cover' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'gallery' => ['array', 'list', 'max:6'],
            'gallery.*' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:15360'],
            'remove_gallery_ids' => ['array', 'list', 'max:6'],
            'remove_gallery_ids.*' => ['required', 'integer', 'distinct'],
        ];
    }
}
