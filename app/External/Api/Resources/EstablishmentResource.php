<?php

namespace App\External\Api\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class EstablishmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $photo = fn (Media $media) => ['id' => $media->id, 'url' => $media->getAvailableUrl(['optimized'])];
        $cover = $this->getFirstMedia('cover');

        return [
            ...$this->resource->only(['id', 'municipal_id', 'type', 'name', 'description', 'barangay_name',
                'address', 'latitude', 'longitude', 'contact_number', 'contact_email', 'website_url',
                'facebook_url', 'booking_url', 'meta', 'is_published', 'created_at', 'updated_at']),
            'cover' => $cover ? $photo($cover) : null,
            'gallery' => $this->getMedia('gallery')->map($photo)->values(),
        ];
    }
}
