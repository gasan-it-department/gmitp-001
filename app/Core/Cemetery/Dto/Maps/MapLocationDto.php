<?php

namespace App\Core\Cemetery\Dto\Maps;

readonly class MapLocationDto
{
    public function __construct(public string $kind, public string $targetId, public array $points, public int $version, public string $reason) {}

    public static function fromArray(array $data): self
    {
        return new self($data['kind'], $data['target_id'], $data['points'] ?? [], (int) $data['version'], trim($data['reason']));
    }
}
