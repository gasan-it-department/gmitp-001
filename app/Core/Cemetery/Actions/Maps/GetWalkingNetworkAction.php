<?php

namespace App\Core\Cemetery\Actions\Maps;

use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Cemetery\Models\CemeteryWalkingNetwork;
use Illuminate\Support\Facades\DB;

class GetWalkingNetworkAction
{
    public function execute(string $tenant, string $siteId): array
    {
        CemeterySite::forMunicipality($tenant)->findOrFail($siteId);

        return DB::transaction(function () use ($tenant, $siteId) {
            $network = CemeteryWalkingNetwork::forMunicipality($tenant)->sharedLock()->find($siteId);
            if (! $network) {
                return ['version' => 0, 'markers' => [], 'walkways' => [], 'plot_access' => []];
            }

            $access = DB::table('cemetery_map_walkway_access as access')
                ->join('cemetery_plots as plots', 'plots.id', '=', 'access.plot_id')
                ->where('access.municipal_id', $tenant)
                ->where('access.cemetery_site_id', $siteId)
                ->whereNull('plots.deleted_at')
                ->whereNull('plots.parent_plot_id')
                ->get(['access.plot_id', 'access.marker_id']);

            return [
                'version' => $network->version,
                'markers' => $network->markers,
                'walkways' => $network->walkways,
                'plot_access' => $access->all(),
            ];
        });
    }
}
