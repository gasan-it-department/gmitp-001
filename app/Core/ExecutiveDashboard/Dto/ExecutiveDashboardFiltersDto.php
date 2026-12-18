<?php

namespace App\Core\ExecutiveDashboard\Dto;

final readonly class ExecutiveDashboardFiltersDto
{
    public function __construct(public string $municipalId, public array $filters) {}
}
