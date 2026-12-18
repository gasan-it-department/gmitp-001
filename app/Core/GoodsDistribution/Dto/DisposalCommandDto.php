<?php

namespace App\Core\GoodsDistribution\Dto;

final readonly class DisposalCommandDto
{
    public function __construct(public string $municipalId, public string $actorId, public ?string $id, public string $command, public array $data) {}
}
