<?php

namespace App\Core\Cemetery\Actions\Decedents;

use App\Core\Cemetery\Dto\Decedents\DecedentListFiltersDto;
use App\Core\Cemetery\Models\Decedent;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class ListDecedentsAction
{
    private const FINAL_INTERMENT_STATUSES = ['exhumed', 'transferred_out'];

    /** @return array{records: LengthAwarePaginator, summary: array{total: int, awaiting_plot: int, interred: int}} */
    public function execute(string $municipalId, ?DecedentListFiltersDto $filters = null): array
    {
        $filters ??= new DecedentListFiltersDto(
            search: null,
            registrationStatus: null,
            identityStatus: null,
            vitalRecordType: null,
            intermentStatus: null,
            deathYear: null,
        );

        $matching = Decedent::query()
            ->where('municipal_id', $municipalId)
            ->when($filters->registrationStatus, fn (Builder $query, string $status) => $query
                ->where('registration_status', $status))
            ->when($filters->identityStatus, fn (Builder $query, string $status) => $query
                ->where('identity_status', $status))
            ->when($filters->vitalRecordType, fn (Builder $query, string $type) => $query
                ->where('vital_record_type', $type))
            ->when($filters->deathYear, fn (Builder $query, int $year) => $query
                ->whereYear('date_of_death', $year))
            ->when($filters->intermentStatus, function (Builder $query, string $status): void {
                if ($status === 'interred') {
                    $query->whereHas('interments', fn (Builder $intermentQuery) => $intermentQuery->active());

                    return;
                }

                $query->whereDoesntHave('interments', fn (Builder $intermentQuery) => $intermentQuery->active());

                if (in_array($status, self::FINAL_INTERMENT_STATUSES, true)) {
                    $query->whereHas('interments', fn (Builder $intermentQuery) => $this->finalInterments($intermentQuery, $status));

                    return;
                }

                $query->whereDoesntHave('interments', fn (Builder $intermentQuery) => $this->finalInterments($intermentQuery));
            })
            ->when($filters->search !== null, fn (Builder $query) => $this->applySearch($query, $filters->search));

        $summary = $this->summarize($matching);

        return [
            'records' => $matching->with(['currentInterment.plot', 'latestInterment.plot', 'unidentifiedDetail'])
                ->orderByDesc('date_of_registration')
                ->paginate($filters->perPage, total: $summary['total'])
                ->withQueryString(),
            'summary' => $summary,
        ];
    }

    /** @return array{total: int, awaiting_plot: int, interred: int} */
    private function summarize(Builder $matching): array
    {
        // Existence flags count each decedent once, even with multiple historical burials.
        $statuses = (clone $matching)->select('cemetery_decedents.id')->withExists([
            'interments as has_active_interment' => fn (Builder $query) => $query->active(),
            'interments as has_final_interment' => fn (Builder $query) => $this->finalInterments($query),
        ]);

        $counts = $matching->getConnection()->query()->fromSub($statuses->toBase(), 'matching_records')
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw('COUNT(CASE WHEN has_active_interment THEN 1 END) AS interred')
            ->selectRaw('COUNT(CASE WHEN NOT has_active_interment AND NOT has_final_interment THEN 1 END) AS awaiting_plot')
            ->first();

        return [
            'total' => (int) $counts->total,
            'awaiting_plot' => (int) $counts->awaiting_plot,
            'interred' => (int) $counts->interred,
        ];
    }

    private function finalInterments(Builder $query, ?string $status = null): Builder
    {
        return $query->whereIn('end_type', $status === null ? self::FINAL_INTERMENT_STATUSES : [$status])
            ->whereNotNull('ended_at')
            ->whereNull('voided_at');
    }

    private function applySearch(Builder $query, string $search): void
    {
        $search = trim($search);
        $nameTerms = preg_split('/[\s,]+/u', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $referencePattern = $this->searchPattern($search);

        $query->where(function (Builder $matches) use ($nameTerms, $referencePattern): void {
            if ($nameTerms) {
                $matches->where(function (Builder $fullName) use ($nameTerms): void {
                    foreach ($nameTerms as $term) {
                        $pattern = $this->searchPattern($term);
                        $fullName->where(function (Builder $parts) use ($pattern): void {
                            foreach (['first_name', 'middle_name', 'last_name', 'suffix', 'memorial_name'] as $column) {
                                $parts->orWhereRaw("LOWER($column) LIKE ? ESCAPE '!'", [$pattern]);
                            }
                        });
                    }
                });
            }

            $matches->orWhereRaw("LOWER(registry_number) LIKE ? ESCAPE '!'", [$referencePattern])
                ->orWhereRaw("LOWER(death_certificate_no) LIKE ? ESCAPE '!'", [$referencePattern])
                ->orWhereHas('unidentifiedDetail', fn (Builder $detail) => $detail
                    ->whereRaw("LOWER(case_reference) LIKE ? ESCAPE '!'", [$referencePattern]));
        });
    }

    private function searchPattern(string $text): string
    {
        return '%'.strtr(mb_strtolower($text), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }
}
