<?php

namespace App\Core\Cemetery\Actions\Maps;

use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Cemetery\Models\CemeteryWalkingNetwork;
use App\Core\Cemetery\Models\Plot;
use App\Core\Users\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaveWalkingNetworkAction
{
    public function execute(string $tenant, string $siteId, User $actor, array $data): array
    {
        abort_unless((string) $actor->municipal_id === $tenant && $actor->can('cemetery.maps.manage'), 403);

        $markers = [];
        foreach ($data['markers'] as $marker) {
            $marker['id'] = strtolower($marker['id']);
            $marker['point'] = array_map(floatval(...), $marker['point']);
            $markers[$marker['id']] = $marker;
        }
        if (count(array_filter($markers, fn (array $marker) => $marker['kind'] === 'gate')) > 1) {
            throw ValidationException::withMessages(['markers' => 'Only one Main Gate can be configured per site.']);
        }

        $walkways = [];
        $pairs = [];
        foreach ($data['walkways'] as $walkway) {
            $start = $walkway['start_id'] = strtolower($walkway['start_id']);
            $end = $walkway['end_id'] = strtolower($walkway['end_id']);
            if ($start === $end || ! isset($markers[$start], $markers[$end])) {
                throw ValidationException::withMessages(['walkways' => 'A walkway must connect two different saved markers.']);
            }
            $pair = min($start, $end).':'.max($start, $end);
            if (isset($pairs[$pair])) {
                throw ValidationException::withMessages(['walkways' => 'These markers are already connected. Edit the existing walkway instead.']);
            }
            $pairs[$pair] = true;
            $walkway['id'] = strtolower($walkway['id']);
            $walkway['points'] = array_map(fn (array $point) => array_map(floatval(...), $point), $walkway['points']);
            $points = [$markers[$start]['point'], ...$walkway['points'], $markers[$end]['point']];
            for ($i = 1; $i < count($points); $i++) {
                if ($points[$i] === $points[$i - 1]) {
                    throw ValidationException::withMessages(['walkways' => 'Remove repeated points from the walkway.']);
                }
            }
            $walkways[] = $walkway;
        }

        $links = array_map(function (array $link) use ($markers) {
            $link['marker_id'] = strtolower($link['marker_id']);
            if (! isset($markers[$link['marker_id']])) {
                throw ValidationException::withMessages(['plot_access' => 'Each plot access point must use a saved marker.']);
            }

            return $link;
        }, $data['plot_access']);

        return DB::transaction(function () use ($tenant, $siteId, $actor, $data, $markers, $walkways, $links) {
            CemeterySite::forMunicipality($tenant)->where('status', 'active')->lockForUpdate()->findOrFail($siteId);
            $network = CemeteryWalkingNetwork::forMunicipality($tenant)->lockForUpdate()->find($siteId);
            abort_if(($network?->version ?? 0) !== (int) $data['version'], 409, 'The walking map changed. Reload it before saving.');

            $plotIds = array_column($links, 'plot_id');
            if ($plotIds && Plot::forMunicipality($tenant)->where('cemetery_site_id', $siteId)
                ->whereNull('parent_plot_id')->whereIn('id', $plotIds)->count() !== count($plotIds)) {
                throw ValidationException::withMessages(['plot_access' => 'Link a physical plot or the apartment container at this cemetery site, not an individual niche.']);
            }

            $network ??= new CemeteryWalkingNetwork(['cemetery_site_id' => $siteId, 'municipal_id' => $tenant]);
            $network->fill([
                'markers' => array_values($markers),
                'walkways' => $walkways,
                'version' => (int) $data['version'] + 1,
            ])->save();

            DB::table('cemetery_map_walkway_access')->where('municipal_id', $tenant)->where('cemetery_site_id', $siteId)->delete();
            foreach (array_chunk($links, 200) as $chunk) {
                DB::table('cemetery_map_walkway_access')->insert(array_map(
                    fn (array $link) => [...$link, 'municipal_id' => $tenant, 'cemetery_site_id' => $siteId],
                    $chunk,
                ));
            }

            activity('cemetery_mapping')
                ->causedBy($actor)
                ->event('walking_network_saved')
                ->withProperties([
                    'municipal_id' => $tenant,
                    'site_id' => $siteId,
                    'version' => $network->version,
                    'reason' => $data['reason'],
                    'marker_count' => count($markers),
                    'walkway_count' => count($walkways),
                    'plot_access_count' => count($links),
                ])
                ->log('Cemetery walking network changed');

            return [
                'version' => $network->version,
                'markers' => $network->markers,
                'walkways' => $network->walkways,
                'plot_access' => $links,
            ];
        }, 3);
    }
}
