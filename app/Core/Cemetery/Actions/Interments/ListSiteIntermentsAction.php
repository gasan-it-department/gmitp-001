<?php

namespace App\Core\Cemetery\Actions\Interments;

use App\Core\Cemetery\Models\CemeteryMapLocation;
use App\Core\Cemetery\Models\Interment;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class ListSiteIntermentsAction
{
    public function execute(
        string $municipalId,
        string $cemeterySiteId,
        ?string $search = null,
        ?string $sectionId = null,
        ?string $blockId = null,
        bool $unmappedOnly = false,
    ): LengthAwarePaginator {
        $query = Interment::query()
            ->with([
                'decedent.unidentifiedDetail',
                'plot.parent',
                'plot.block.section',
            ])
            ->forMunicipality($municipalId)
            ->active()
            ->whereHas('plot', function (Builder $plot) use ($municipalId, $cemeterySiteId, $sectionId, $blockId, $unmappedOnly): void {
                $plot->forMunicipality($municipalId)->where('cemetery_site_id', $cemeterySiteId);

                if ($sectionId || $blockId) {
                    $plot->whereHas('block', fn (Builder $block) => $block
                        ->forMunicipality($municipalId)
                        ->where('cemetery_site_id', $cemeterySiteId)
                        ->when($sectionId, fn (Builder $q) => $q->where('section_id', $sectionId))
                        ->when($blockId, fn (Builder $q) => $q->whereKey($blockId)));
                }

                if ($unmappedOnly) {
                    $pin = CemeteryMapLocation::forMunicipality($municipalId)
                        ->where('cemetery_site_id', $cemeterySiteId)
                        ->where('kind', 'plot')
                        ->whereJsonLength('points', 1)
                        ->whereRaw('cemetery_map_locations.plot_id = COALESCE(cemetery_plots.parent_plot_id, cemetery_plots.id)')
                        ->selectRaw('1');

                    $plot->whereNotExists($pin);
                }
            });

        if ($search !== null && trim($search) !== '') {
            $this->applySearch($query, $municipalId, $cemeterySiteId, trim($search));
        }

        return $query
            ->orderByRaw('interment_date IS NULL')
            ->latest('interment_date')
            ->latest()
            ->orderByDesc('id')
            ->paginate(25, ['*'], 'interments_page')
            ->withQueryString()
            ->appends(['tab' => 'interments']);
    }

    private function applySearch(Builder $query, string $municipalId, string $siteId, string $search): void
    {
        $terms = preg_split('/[\s,]+/u', $search, -1, PREG_SPLIT_NO_EMPTY);
        $pattern = $this->pattern(preg_replace('/\s+/u', ' ', $search) ?? $search);

        $query->where(function (Builder $matches) use ($municipalId, $siteId, $terms, $pattern, $search): void {
            if ($terms) {
                $matches->whereHas('decedent', function (Builder $decedent) use ($municipalId, $terms): void {
                    $decedent->forMunicipality($municipalId);
                    foreach ($terms as $term) {
                        $decedent->where(function (Builder $names) use ($term): void {
                            $pattern = $this->pattern($term);
                            foreach (['first_name', 'middle_name', 'last_name', 'suffix', 'memorial_name'] as $column) {
                                $names->orWhereRaw("LOWER($column) LIKE ? ESCAPE '!'", [$pattern]);
                            }
                        });
                    }
                });
            }

            $matches->orWhereHas('plot', fn (Builder $plot) => $plot->where(fn (Builder $labels) => $labels
                ->whereRaw("LOWER(cemetery_plots.name) LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereNicheLabel($search)
                ->orWhereHas('parent', fn (Builder $parent) => $parent
                    ->forMunicipality($municipalId)
                    ->where('cemetery_site_id', $siteId)
                    ->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$pattern]))));
        });
    }

    private function pattern(string $text): string
    {
        return '%'.strtr(mb_strtolower($text), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
