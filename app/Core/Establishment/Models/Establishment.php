<?php

namespace App\Core\Establishment\Models;

use App\Core\Establishment\Enums\EstablishmentType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class Establishment extends Model implements HasMedia
{
    use HasUlids, InteractsWithMedia, SoftDeletes;

    protected $table = 'establishment_listings';

    protected $fillable = ['type', 'name', 'owner_name', 'contact_person', 'description', 'barangay_name', 'address', 'latitude', 'longitude',
        'contact_number', 'landline', 'contact_email', 'website_url', 'facebook_url', 'booking_url', 'meta'];

    protected $attributes = ['is_published' => false];

    protected $hidden = ['owner_name', 'contact_person'];

    protected $casts = ['type' => EstablishmentType::class, 'is_published' => 'boolean',
        'latitude' => 'decimal:6', 'longitude' => 'decimal:6', 'meta' => 'array'];

    public function scopePublishedForMunicipality(Builder $query, string $municipalId): Builder
    {
        return $query->where('municipal_id', $municipalId)->where('is_published', true);
    }

    public function registerMediaCollections(): void
    {
        foreach (['cover', 'gallery'] as $collection) {
            $this->addMediaCollection($collection)->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp']);
        }
    }

    public function registerMediaConversions(?Media $media = null): void
    {
        $this->addMediaConversion('optimized')
            ->width(1200)
            ->format('webp')
            ->quality(80)
            ->performOnCollections('cover', 'gallery')
            ->nonQueued();
    }
}
