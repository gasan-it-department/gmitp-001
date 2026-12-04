<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\UnableToCheckFileExistence;
use League\Flysystem\UnableToRetrieveMetadata;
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
        $this->addMediaCollection('map_reference')
            ->singleFile()
            ->useDisk(config('cemetery.map_disk', 'local'))
            ->acceptsMimeTypes(['image/png', 'image/webp']);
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

    /** @return array{disk: string, path: string, mime: string|null, size: int}|null */
    public function imageForDisplay(bool $fullResolution = false): ?array
    {
        $media = $this->getFirstMedia('map_reference');
        if (! $media) {
            return null;
        }

        $original = $media->getPathRelativeToRoot();
        try {
            if (! Storage::disk($media->disk)->fileExists($original)) {
                return null;
            }
        } catch (UnableToCheckFileExistence $exception) {
            report($exception);

            return null;
        }

        if (! $fullResolution && $media->hasGeneratedConversion(self::LOCATOR_CONVERSION)) {
            $disk = $media->conversions_disk ?: $media->disk;
            $optimized = $media->getPathRelativeToRoot(self::LOCATOR_CONVERSION);
            try {
                $size = Storage::disk($disk)->size($optimized);
            } catch (UnableToRetrieveMetadata) {
                $size = 0;
            }
            if ($size > 0 && $size < $media->size) {
                return ['disk' => $disk, 'path' => $optimized, 'mime' => 'image/webp', 'size' => $size];
            }
        }

        return ['disk' => $media->disk, 'path' => $original, 'mime' => $media->mime_type, 'size' => (int) $media->size];
    }
}
