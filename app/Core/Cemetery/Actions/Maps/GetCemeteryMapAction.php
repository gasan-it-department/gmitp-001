<?php

namespace App\Core\Cemetery\Actions\Maps;

use App\Core\Cemetery\Enums\PlotOccupancyMode;
use App\Core\Cemetery\Models\Block;
use App\Core\Cemetery\Models\CemeteryMapBackground;
use App\Core\Cemetery\Models\CemeteryMapLocation;
use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Cemetery\Models\Decedent;
use App\Core\Cemetery\Models\Interment;
use App\Core\Cemetery\Models\Plot;
use App\Core\Cemetery\Models\Section;

class GetCemeteryMapAction
{
    public function execute(string $tenant, string $siteId, bool $includeDrafts = false): array
    {
        $site = CemeterySite::forMunicipality($tenant)->findOrFail($siteId);
        $targets = collect([['id' => $site->id, 'kind' => 'site', 'label' => $site->name, 'parent_id' => null]]);
        foreach (['section' => Section::class, 'block' => Block::class] as $kind => $model) {
            $rows = $model::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->get();
            foreach ($rows as $row) {
                $targets->push(['id' => $row->id, 'kind' => $kind, 'label' => $row->name, 'parent_id' => $kind === 'section' ? $siteId : $row->section_id]);
            }
        }
        $backgrounds = CemeteryMapBackground::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->when(! $includeDrafts, fn ($q) => $q->where('active', true))->when(! app()->environment(['local', 'testing']), fn ($q) => $q->where('local_only', false))->with('media')->latest()->get();
        $locations = CemeteryMapLocation::forMunicipality($tenant)->where('cemetery_site_id', $siteId);
        $mappedPlots = Plot::forMunicipality($tenant)->where('cemetery_site_id', $siteId)
            ->whereIn('id', (clone $locations)->whereNotNull('plot_id')->select('plot_id'))
            ->get(['id', 'name', 'block_id'])->keyBy('id');

        return [
            'site' => $site->only('id', 'name', 'status'),
            'targets' => $targets,
            'locations' => $locations->get()->map(function (CemeteryMapLocation $location) use ($mappedPlots) {
                $plot = $mappedPlots->get($location->plot_id);

                return $location->toArray() + ($plot ? ['plot_label' => $plot->name, 'plot_block_id' => $plot->block_id] : []);
            }),
            'backgrounds' => $backgrounds->map(fn ($b) => $this->background($b)),
        ];
    }

    public function blockTargets(string $tenant, string $siteId, string $blockId): array
    {
        CemeterySite::forMunicipality($tenant)->findOrFail($siteId);
        Block::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->findOrFail($blockId);

        return Plot::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->where('block_id', $blockId)
            ->whereNull('parent_plot_id')->get(['id', 'name'])
            ->map(fn (Plot $plot) => ['id' => $plot->id, 'kind' => 'plot', 'label' => $plot->name, 'parent_id' => $blockId])
            ->all();
    }

    public function background(CemeteryMapBackground $b): array
    {
        return [...$b->only('id', 'name', 'category', 'format', 'bounds', 'features', 'attribution', 'local_only', 'active', 'version'), 'file_name' => $b->format === 'image' ? $b->getFirstMedia('map_reference')?->file_name : null, 'url' => $b->format === 'image' ? route('cemetery-sites.map.background.file', ['cemetery_site_id' => $b->cemetery_site_id, 'background_id' => $b->id]) : null];
    }

    public function locate(string $tenant, string $siteId, string $plotId): array
    {
        CemeterySite::forMunicipality($tenant)->findOrFail($siteId);
        $plot = Plot::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->with('block.section', 'parent')->findOrFail($plotId);
        $mapPlot = $plot->parent ?? $plot;
        $isApartment = $mapPlot->occupancy_mode === PlotOccupancyMode::SLOTTED;
        $location = null;
        $precision = 'unmapped';
        foreach (['plot' => $mapPlot->id, 'block' => $plot->block_id, 'section' => $plot->block?->section_id] as $kind => $id) {
            $candidate = CemeteryMapLocation::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->where($kind.'_id', $id)->first();
            if ($candidate && count($candidate->points)) {
                $location = $candidate;
                $precision = $kind;
                break;
            }
        }
        $occupants = Interment::forMunicipality($tenant)->active()->where('plot_id', $plotId)->with('decedent')->get()->filter(fn ($i) => $i->decedent && $i->decedent->municipal_id === $tenant)->map(fn ($i) => $this->name($i->decedent))->values();

        return [
            'plot_id' => $plotId,
            'label' => $plot->slot_label ?? $plot->name,
            'section_id' => $plot->block?->section_id,
            'block_id' => $plot->block_id,
            'section_name' => $plot->block?->section?->name,
            'block_name' => $plot->block?->name,
            'mapping_target' => ['id' => $mapPlot->id, 'label' => $mapPlot->slot_label ?? $mapPlot->name, 'is_apartment' => $isApartment],
            'precision' => $precision,
            'points' => $location?->points ?? [],
            'occupants' => $occupants,
            'message' => match (true) {
                $precision === 'unmapped' => 'Location not yet mapped.',
                $precision === 'plot' && $isApartment => 'Apartment building location. Use the floor/row/niche label.',
                $precision === 'plot' => 'Plot location. Use the grave marker to confirm.',
                default => ucfirst($precision).' location only.',
            },
        ];
    }

    public function search(string $tenant, string $siteId, string $search, ?string $sectionId = null, ?string $blockId = null, bool $unmappedOnly = false): array
    {
        CemeterySite::forMunicipality($tenant)->findOrFail($siteId);
        $search = trim($search);
        $singleDigit = strlen($search) === 1 && ctype_digit($search);
        if ($search === '' ? ! $sectionId && ! $blockId && ! $unmappedOnly : mb_strlen($search) < 2 && ! $singleDigit) {
            return [];
        }

        $scope = Plot::forMunicipality($tenant)->where('cemetery_site_id', $siteId)
            ->when($sectionId || $blockId, fn ($query) => $query->whereHas('block', fn ($blocks) => $blocks
                ->forMunicipality($tenant)
                ->where('cemetery_site_id', $siteId)
                ->when($sectionId, fn ($blocks) => $blocks->where('section_id', $sectionId))
                ->when($blockId, fn ($blocks) => $blocks->whereKey($blockId))));

        if ($unmappedOnly) {
            $mapped = CemeteryMapLocation::forMunicipality($tenant)->where('cemetery_site_id', $siteId)
                ->where('kind', 'plot')
                ->whereJsonLength('points', '>', 0)
                ->whereRaw('cemetery_map_locations.plot_id = coalesce(cemetery_plots.parent_plot_id, cemetery_plots.id)')
                ->selectRaw('1');
            $scope->whereNotExists($mapped);
        }

        $plots = (clone $scope)->with('block.section')
            ->when($search === '', fn ($plots) => $plots->whereNull('parent_plot_id'), fn ($plots) => $plots->where(fn ($match) => $match->whereRaw('lower(name) LIKE ?', [$this->pattern($search)])->orWhereNicheLabel($search)))
            ->orderBy('name')->orderBy('id')->limit(20)->get()
            ->map(fn (Plot $plot) => $this->matchResult($plot));

        if ($search === '' || $singleDigit) {
            return $plots->all();
        }

        $terms = preg_split('/\s+/u', $search, -1, PREG_SPLIT_NO_EMPTY);
        $interments = Interment::forMunicipality($tenant)->active()->whereIn('plot_id', $scope->select('id'))->whereHas('decedent', fn ($q) => $q->where('municipal_id', $tenant)->where(function ($q) use ($terms) {
            foreach ($terms as $term) {
                $q->where(function ($names) use ($term) {
                    $pattern = $this->pattern($term);
                    foreach (['first_name', 'last_name', 'middle_name', 'suffix', 'memorial_name', 'registry_number'] as $column) {
                        $names->orWhereRaw('lower('.$column.') LIKE ?', [$pattern]);
                    }
                });
            }
        }))->with(['decedent', 'plot.block.section'])->orderBy('id')->limit(20)->get()
            ->filter(fn (Interment $interment) => $interment->plot && $interment->decedent)
            ->map(fn (Interment $interment) => $this->matchResult($interment->plot, $interment->decedent));

        return $interments->concat($plots)->values()->all();
    }

    private function pattern(string $text): string
    {
        return '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], mb_strtolower($text)).'%';
    }

    private function matchResult(Plot $plot, ?Decedent $decedent = null): array
    {
        $label = $plot->slot_label ?? $plot->name;

        return [
            'name' => $decedent ? $this->name($decedent) : $label,
            'plot_id' => $plot->id,
            'decedent_id' => $decedent?->id,
            'plot_label' => $label,
            'section_name' => $plot->block?->section?->name,
            'block_name' => $plot->block?->name,
        ];
    }

    private function name(Decedent $d): string
    {
        return trim(implode(' ', array_filter([$d->first_name, $d->middle_name, $d->last_name, $d->suffix]))) ?: ($d->memorial_name ?: 'UNIDENTIFIED '.$d->registry_number);
    }
}
