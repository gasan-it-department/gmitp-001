<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;

class CemeteryMapBackground extends Model implements HasMedia
{
    use BelongsToMunicipality, HasUlids, InteractsWithMedia;

    protected $guarded = [];

    protected $casts = ['bounds' => 'array', 'features' => 'array', 'active' => 'boolean', 'local_only' => 'boolean', 'version' => 'integer'];

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('map_reference')->singleFile()->useDisk('local')->acceptsMimeTypes(['image/png', 'image/webp']);
    }
}
