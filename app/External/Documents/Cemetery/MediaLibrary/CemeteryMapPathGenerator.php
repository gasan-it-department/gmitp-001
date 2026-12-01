<?php

namespace App\External\Documents\Cemetery\MediaLibrary;

use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\DefaultPathGenerator;

class CemeteryMapPathGenerator extends DefaultPathGenerator
{
    protected function getBasePath(Media $media): string
    {
        $background = $media->model;

        return "{$background->municipal_id}/cemetery/maps/{$background->cemetery_site_id}/{$background->id}/{$media->id}";
    }
}
