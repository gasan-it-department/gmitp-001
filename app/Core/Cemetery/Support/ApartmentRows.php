<?php

namespace App\Core\Cemetery\Support;

use App\Core\Cemetery\Models\Plot;
use Illuminate\Container\Attributes\Scoped;

#[Scoped]
final class ApartmentRows
{
    private array $bySite = [];

    public function needsRowLabel(Plot $slot): bool
    {
        // Load the exceptions once per site, not once per niche in a report.
        $key = $slot->municipal_id.':'.$slot->cemetery_site_id;
        $this->bySite[$key] ??= Plot::query()->forMunicipality($slot->municipal_id)
            ->where('cemetery_site_id', $slot->cemetery_site_id)
            ->whereNotNull('parent_plot_id')->where('row', '!=', 'R1')
            ->distinct()->pluck('parent_plot_id')->flip()->all();

        return isset($this->bySite[$key][$slot->parent_plot_id]);
    }
}
