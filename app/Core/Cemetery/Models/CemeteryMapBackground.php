<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class CemeteryMapBackground extends Model implements HasMedia
{
    use BelongsToMunicipality, HasUlids, InteractsWithMedia;

    public const LOCATOR_CONVERSION = 'locator';

    protected $guarded = [];

    protected $casts = ['bounds' => 'array', 'features' => 'array', 'active' => 'boolean', 'local_only' => 'boolean', 'version' => 'integer'];

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('map_reference')->singleFile()->useDisk('local')->acceptsMimeTypes(['image/png', 'image/webp']);
    }

    public function registerMediaConversions(?Media $media = null): void
    {
        $this->addMediaConversion(self::LOCATOR_CONVERSION)
            ->performOnCollections('map_reference')
            ->fit(Fit::Max, 2560, 2560)
            ->format('webp')
            ->quality(88)
            ->queued();
    }

    /** @return array{path: string, mime: string|null}|null */
    public function imageForDisplay(bool $fullResolution = false): ?array
    {
        $media = $this->getFirstMedia('map_reference');
        $original = $media?->getPath();
        if (! $original || ! is_file($original)) {
            return null;
        }

        if (! $fullResolution && $media->hasGeneratedConversion(self::LOCATOR_CONVERSION)) {
            $optimized = $media->getPath(self::LOCATOR_CONVERSION);
            $size = is_file($optimized) ? filesize($optimized) : false;
            if ($size > 0 && $size < $media->size) {
                return ['path' => $optimized, 'mime' => 'image/webp'];
            }
        }

        return ['path' => $original, 'mime' => $media->mime_type];
    }
}
