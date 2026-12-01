<?php

namespace App\Core\Cemetery\Actions\Decedents;

use App\Core\Cemetery\Dto\Decedents\DecedentListFiltersDto;
use App\Core\Cemetery\Models\Decedent;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class ListDecedentsAction
{
    private const FINAL_INTERMENT_STATUSES = ['exhumed', 'transferred_out'];

    public function execute(string $municipalId, ?DecedentListFiltersDto $filters = null): LengthAwarePaginator
    {
        $filters ??= new DecedentListFiltersDto(
            search: null,
            registrationStatus: null,
            identityStatus: null,
            vitalRecordType: null,
            intermentStatus: null,
            deathYear: null,
        );

        return Decedent::query()
            ->with(['currentInterment.plot', 'latestInterment.plot', 'unidentifiedDetail'])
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
                    $query->whereHas('interments', fn (Builder $intermentQuery) => $intermentQuery
                        ->where('end_type', $status)
                        ->whereNotNull('ended_at')
                        ->whereNull('voided_at'));

                    return;
                }

                $query->whereDoesntHave('interments', fn (Builder $intermentQuery) => $intermentQuery
                    ->whereIn('end_type', self::FINAL_INTERMENT_STATUSES)
                    ->whereNotNull('ended_at')
                    ->whereNull('voided_at'));
            })
            ->when($filters->search !== null, fn (Builder $query) => $this->applySearch($query, $filters->search))
            ->orderByDesc('date_of_registration')
            ->paginate($filters->perPage)
            ->withQueryString();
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
