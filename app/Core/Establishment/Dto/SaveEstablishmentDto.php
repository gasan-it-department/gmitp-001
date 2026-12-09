<?php

namespace App\Core\Establishment\Dto;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;

final readonly class SaveEstablishmentDto
{
    public function __construct(
        public string $municipalId,
        public array $attributes,
        public ?UploadedFile $cover,
        public array $gallery,
        public array $removeGalleryIds,
    ) {}

    public static function fromValidated(string $municipalId, array $data): self
    {
        return new self($municipalId, Arr::except($data, ['cover', 'gallery', 'remove_gallery_ids']),
            $data['cover'] ?? null, $data['gallery'] ?? [], $data['remove_gallery_ids'] ?? []);
    }
}
