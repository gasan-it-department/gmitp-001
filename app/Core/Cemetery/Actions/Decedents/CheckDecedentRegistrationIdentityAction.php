<?php

namespace App\Core\Cemetery\Actions\Decedents;

use App\Core\Cemetery\Enums\IdentityStatus;
use App\Core\Cemetery\Models\Decedent;

class CheckDecedentRegistrationIdentityAction
{
    private const MATCH_LIMIT = 10;

    public function execute(string $municipalId, array $identity): array
    {
        $memorial = $identity['name_kind'] === 'memorial_name';
        $names = $memorial ? ['memorial_name'] : ['first_name', 'last_name'];
        $query = Decedent::forMunicipality($municipalId)->where('identity_status', IdentityStatus::IDENTIFIED->value);

        foreach ($names as $column) {
            // Names are stored uppercase, but older imports can differ in case or spacing.
            $query->whereRaw("UPPER(REPLACE($column, ' ', '')) = ?", [mb_strtoupper(str_replace(' ', '', trim($identity[$column])))]);
        }

        $dates = array_filter(array_intersect_key($identity, array_flip(['date_of_birth', 'date_of_death'])));
        if ($dates) {
            $scores = array_map(fn (string $column) => "CASE WHEN $column = ? THEN 1 ELSE 0 END", array_keys($dates));
            $query->orderByRaw('('.implode(' + ', $scores).') DESC', array_values($dates));
        }

        $matches = $query->latest('id')->limit(self::MATCH_LIMIT + 1)->get([
            'id', 'first_name', 'middle_name', 'last_name', 'suffix', 'memorial_name',
            'date_of_birth', 'date_of_death', 'registration_status',
        ]);
        $withinMunicipality = fn ($relation) => $relation->forMunicipality($municipalId);
        $candidates = $matches->take(self::MATCH_LIMIT)->load([
            'currentInterment' => $withinMunicipality,
            'currentInterment.plot' => $withinMunicipality,
            'currentInterment.plot.cemeterySite' => $withinMunicipality,
            'currentInterment.plot.block' => $withinMunicipality,
            'currentInterment.plot.block.section' => $withinMunicipality,
        ]);

        return [
            'candidates' => $candidates->map(function (Decedent $decedent) use ($dates, $memorial): array {
                $plot = $decedent->currentInterment?->plot;
                $birth = $decedent->date_of_birth?->toDateString();
                $death = $decedent->date_of_death?->toDateString();

                return [
                    'id' => $decedent->id,
                    'full_name' => $memorial
                        ? $decedent->memorial_name
                        : implode(' ', array_filter([$decedent->first_name, $decedent->middle_name, $decedent->last_name, $decedent->suffix], 'filled')),
                    'registration_status' => $decedent->registration_status->label(),
                    'date_of_birth' => $birth,
                    'date_of_death' => $death,
                    'same_birth_date' => $birth !== null && $birth === ($dates['date_of_birth'] ?? null),
                    'same_death_date' => $death !== null && $death === ($dates['date_of_death'] ?? null),
                    'current_burial' => $plot ? [
                        'site' => $plot->cemeterySite?->name,
                        'section' => $plot->block?->section?->name,
                        'block' => $plot->block?->name,
                        'plot' => $plot->slotLabel,
                    ] : null,
                ];
            })->values()->all(),
            'more' => $matches->count() > self::MATCH_LIMIT,
        ];
    }
}
