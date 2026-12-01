<?php

namespace App\Core\Cemetery\Actions;

use App\Core\Cemetery\Dto\Plots\PlotListFiltersDto;
use App\Core\Cemetery\Models\Plot;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;

class ListPlotsAction
{
    public function execute(
        string $municipalId,
        string $cemeterySiteId,
        ?PlotListFiltersDto $filters = null,
    ): LengthAwarePaginator {
        $filters ??= new PlotListFiltersDto(
            search: null,
            status: null,
            type: null,
            sectionId: null,
            blockId: null,
            row: null,
        );

        $query = Plot::query()
            ->select('cemetery_plots.*')
            ->leftJoin('cemetery_blocks', fn (JoinClause $join) => $join
                ->on('cemetery_blocks.id', '=', 'cemetery_plots.block_id')
                ->on('cemetery_blocks.municipal_id', '=', 'cemetery_plots.municipal_id')
                ->whereNull('cemetery_blocks.deleted_at'))
            ->leftJoin('cemetery_sections', fn (JoinClause $join) => $join
                ->on('cemetery_sections.id', '=', 'cemetery_blocks.section_id')
                ->on('cemetery_sections.municipal_id', '=', 'cemetery_plots.municipal_id')
                ->on('cemetery_sections.cemetery_site_id', '=', 'cemetery_plots.cemetery_site_id')
                ->whereNull('cemetery_sections.deleted_at'))
            ->with(['block.section'])
            ->withCount([
                'interments' => fn (Builder $query) => $query->active(),
                'slots as occupied_slots_count' => fn (Builder $query) => $query
                    ->whereHas('interments', fn (Builder $intermentQuery) => $intermentQuery->active()),
            ])
            ->forMunicipality($municipalId)
            ->where('cemetery_plots.cemetery_site_id', $cemeterySiteId)
            ->when($filters->scope === PlotListFiltersDto::SCOPE_TOP_LEVEL, fn (Builder $query) => $query
                ->whereNull('parent_plot_id'))
            ->when($filters->scope === PlotListFiltersDto::SCOPE_ASSIGNABLE, fn (Builder $query) => $query
                ->whereNotNull('cemetery_plots.status')
                ->whereDoesntHave('slots'))
            ->when($filters->status, fn (Builder $query, string $status) => $query
                ->where('cemetery_plots.status', $status))
            ->when($filters->type, fn (Builder $query, string $type) => $query
                ->where('type', $type))
            ->when($filters->blockId, fn (Builder $query, string $blockId) => $query
                ->where('block_id', $blockId))
            ->when($filters->sectionId, fn (Builder $query, string $sectionId) => $query
                ->whereHas('block', fn (Builder $blockQuery) => $blockQuery
                    ->where('section_id', $sectionId)))
            ->when($filters->row, fn (Builder $query, string $row) => $query
                ->whereRaw('LOWER(row) = ?', [mb_strtolower($row)]))
            ->when($filters->search, fn (Builder $query, string $search) => $this->applySearch($query, $search));

        $this->orderByNumberedName($query, 'cemetery_sections.name');
        $query->orderBy('cemetery_sections.id');
        $this->orderByNumberedName($query, 'cemetery_blocks.name');
        $query->orderBy('cemetery_blocks.id');
        $this->orderByNumberedName($query, 'cemetery_plots.name');

        return $query
            ->orderBy('level')
            ->orderBy('row')
            ->orderBy('position')
            ->orderBy('cemetery_plots.id')
            ->paginate($filters->perPage)
            ->withQueryString();
    }

    private function orderByNumberedName(Builder $query, string $column): void
    {
        $name = "LOWER($column)";
        $query->orderByRaw("$column IS NULL");

        switch ($query->getConnection()->getDriverName()) {
            case 'pgsql':
                $query->orderByRaw("SUBSTRING($name FROM '^[^0-9]*')")
                    ->orderByRaw("COALESCE(CAST(SUBSTRING($name FROM '[0-9]+') AS NUMERIC), 0)");
                break;
            case 'sqlite':
                // SQLite has no regex extraction; find the first digit and cast from there.
                $offsets = array_map(fn (int $digit) => "COALESCE(NULLIF(INSTR($name, '$digit'), 0), LENGTH($name) + 1)", range(0, 9));
                $offset = 'MIN('.implode(', ', $offsets).')';
                $query->orderByRaw("SUBSTR($name, 1, $offset - 1)")
                    ->orderByRaw("CAST(SUBSTR($name, $offset) AS INTEGER)");
                break;
        }

        $query->orderByRaw($name);
    }

    private function applySearch(Builder $query, string $search): void
    {
        $term = '%'.mb_strtolower(trim($search)).'%';

        $query->where(function (Builder $query) use ($term, $search): void {
            $query
                ->whereRaw('LOWER(cemetery_plots.name) LIKE ?', [$term])
                ->orWhereNicheLabel($search)
                ->orWhereRaw('LOWER(row) LIKE ?', [$term])
                ->orWhereRaw('LOWER(position) LIKE ?', [$term])
                ->orWhereHas('block', fn (Builder $blockQuery) => $blockQuery
                    ->whereRaw('LOWER(name) LIKE ?', [$term])
                    ->orWhereHas('section', fn (Builder $sectionQuery) => $sectionQuery
                        ->whereRaw('LOWER(name) LIKE ?', [$term])));
        });
    }
}
