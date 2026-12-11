<?php

namespace App\External\Api\Resources;

use App\Core\Establishment\Enums\EstablishmentType;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class EstablishmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $photo = fn (Media $media) => ['id' => $media->id, 'url' => $media->getAvailableUrl(['optimized'])];
        $cover = $this->getFirstMedia('cover');
        $admin = $request->routeIs('api.establishments.*');

        return [
            ...$this->resource->only(['id', 'municipal_id', 'type', 'name', 'barangay_name',
                'address', 'latitude', 'longitude', 'contact_number', 'landline', 'contact_email', 'website_url',
                'facebook_url', 'booking_url', 'meta', 'is_published', 'created_at', 'updated_at']),
            ...($admin ? $this->resource->only(['owner_name', 'contact_person']) : []),
            'description' => $admin || filled($this->description) ? $this->description : $this->publicDescription($request),
            'cover' => $cover ? $photo($cover) : null,
            'gallery' => $this->getMedia('gallery')->map($photo)->values(),
        ];
    }

    private function publicDescription(Request $request): string
    {
        $town = app('current_municipality');
        // All listings on this page share the same municipality.
        if (! $request->attributes->has('establishment_location')) {
            $province = ctype_digit((string) $town->psgc_municipal_id)
                ? DB::table('psgc_municipalities as m')
                    ->join('psgc_provinces as p', 'p.id', '=', 'm.province_id')
                    ->where('m.id', $town->psgc_municipal_id)->value('p.name')
                : null;
            $request->attributes->set('establishment_location', implode(', ', array_filter([$town->name, $province])));
        }

        $location = $request->attributes->get('establishment_location');
        if (filled($this->barangay_name)) {
            $location = "Barangay {$this->barangay_name}, {$location}";
        }
        $inquiries = match ($this->type) {
            EstablishmentType::HOTEL => 'room availability and current rates',
            EstablishmentType::RESORT => 'amenities, entrance fees, and availability',
        };

        return "{$this->name} is a {$this->type->value} located in {$location}. For {$inquiries}, please contact the establishment directly.";
    }
}
