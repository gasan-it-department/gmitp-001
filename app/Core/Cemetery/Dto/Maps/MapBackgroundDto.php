<?php

namespace App\Core\Cemetery\Dto\Maps;

use Illuminate\Http\UploadedFile;

readonly class MapBackgroundDto
{
    public function __construct(public array $attributes, public ?UploadedFile $image) {}
}
