<?php

namespace App\Core\GoodsDistribution\Dto;

use Illuminate\Database\Query\Builder;

final readonly class GoodsReportFiltersDto
{
    public function __construct(public string $municipalId, public string $from, public string $to, public ?string $programId = null, public ?string $locationId = null, public ?string $itemId = null, public ?string $barangay = null) {}

    public function scope(Builder $q, string $owner, string $line, ?string $program = null): Builder
    {
        return $q->where("$owner.municipal_id", $this->municipalId)->where("$line.municipal_id", $this->municipalId)
            ->when($this->programId, fn ($q, $id) => $q->where(($program ?? $owner).'.program_id', $id))
            ->when($this->locationId, fn ($q, $id) => $q->where("$owner.storage_location_id", $id))
            ->when($this->itemId, fn ($q, $id) => $q->where("$line.item_id",$id));
    }
}
