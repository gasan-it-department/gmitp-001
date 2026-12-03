<?php

namespace App\Core\Cemetery\Actions;

use App\Core\Cemetery\Enums\PlotOccupancyMode;
use App\Core\Cemetery\Enums\PlotStatus;
use App\Core\Cemetery\Models\Plot;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class GetAvailablePlotsAction
{
    public function execute(string $municipalId, ?string $cemeterySiteId = null, ?string $sectionId = null): Collection
    {
        return $this->withOptionDetails($this->availableQuery($municipalId, $cemeterySiteId))
            ->inInventoryOrder()
            ->when($sectionId !== null, fn ($query) => $query->where('cemetery_sections.id', $sectionId))
            ->get();
    }

    public function find(string $municipalId, string $cemeterySiteId, string $plotId): ?Plot
    {
        return $this->withOptionDetails($this->availableQuery($municipalId, $cemeterySiteId))->find($plotId);
    }

    public function contains(string $municipalId, string $cemeterySiteId, string $plotId): bool
    {
        return $this->availableQuery($municipalId, $cemeterySiteId)->whereKey($plotId)->exists();
    }

    private function withOptionDetails(Builder $query): Builder
    {
        return $query->select('cemetery_plots.*')
            ->with(['block.section', 'parent', 'activeLease'])
            ->withCount(['interments' => fn ($query) => $query->active()]);
    }

    private function availableQuery(string $municipalId, ?string $cemeterySiteId): Builder
    {
        return Plot::query()
            ->forMunicipality($municipalId)
            ->when($cemeterySiteId, fn ($query) => $query->where('cemetery_plots.cemetery_site_id', $cemeterySiteId))
            ->where(function ($query) {
                $query->where(function ($single) {
                    $single
                        ->where('occupancy_mode', PlotOccupancyMode::SINGLE->value)
                        ->where('cemetery_plots.status', PlotStatus::AVAILABLE->value)
                        ->whereDoesntHave('interments', fn ($query) => $query->active());
                })->orWhere(function ($shared) {
                    $shared
                        ->where('occupancy_mode', PlotOccupancyMode::SHARED->value)
                        ->whereIn('cemetery_plots.status', [PlotStatus::AVAILABLE->value, PlotStatus::OCCUPIED->value])
                        ->whereRaw('(
                            select count(*)
                            from cemetery_interments
                            where cemetery_interments.plot_id = cemetery_plots.id
                            and cemetery_interments.ended_at is null
                            and cemetery_interments.voided_at is null
                            and cemetery_interments.deleted_at is null
                        ) < cemetery_plots.capacity');
                });
            });
    }
}
