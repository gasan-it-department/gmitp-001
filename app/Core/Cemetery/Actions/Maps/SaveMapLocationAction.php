<?php

namespace App\Core\Cemetery\Actions\Maps;

use App\Core\Cemetery\Dto\Maps\MapLocationDto;
use App\Core\Cemetery\Models\Block;
use App\Core\Cemetery\Models\CemeteryMapLocation;
use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Cemetery\Models\Plot;
use App\Core\Cemetery\Models\Section;
use App\Core\Cemetery\Support\MapGeometry;
use App\Core\Users\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaveMapLocationAction
{
    public function execute(string $tenant, string $siteId, User $actor, MapLocationDto $dto, bool $remove = false): CemeteryMapLocation
    {
        abort_unless((string) $actor->municipal_id === $tenant && $actor->can('cemetery.maps.manage'), 403);
        abort_unless(in_array($dto->kind, ['site', 'section', 'block', 'plot'], true), 422);
        if (! $dto->reason) {
            throw ValidationException::withMessages(['reason' => 'Enter a reason.']);
        }
        if (! $remove) {
            MapGeometry::validate($dto->points);
        }

        return DB::transaction(function () use ($tenant, $siteId, $actor, $dto, $remove) {
            $site = CemeterySite::forMunicipality($tenant)->where('status', 'active')->lockForUpdate()->findOrFail($siteId);
            if ($dto->kind === 'site') {
                abort_unless($dto->targetId === $siteId, 404);
            } else {
                $model = match ($dto->kind) {
                    'section' => Section::class, 'block' => Block::class, 'plot' => Plot::class
                };
                $target = $model::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->lockForUpdate()->findOrFail($dto->targetId);
                if ($dto->kind === 'plot' && $target->parent_plot_id) {
                    throw ValidationException::withMessages(['target_id' => 'Map the apartment container; child niches share its location.']);
                }
            }
            $query = CemeteryMapLocation::forMunicipality($tenant)->where('cemetery_site_id', $siteId)->where('kind', $dto->kind);
            if ($dto->kind !== 'site') {
                $query->where($dto->kind.'_id', $dto->targetId);
            }
            $row = $query->lockForUpdate()->first();
            abort_if(($row?->version ?? 0) !== $dto->version, 409, 'Location changed. Reload before saving.');
            abort_if($remove && ! $row, 404);
            $old = $row?->points;
            $row ??= new CemeteryMapLocation(['municipal_id' => $tenant, 'cemetery_site_id' => $site->id, 'kind' => $dto->kind, 'created_by' => $actor->id]);
            if ($dto->kind !== 'site') {
                $row->{$dto->kind.'_id'} = $dto->targetId;
            }
            $row->fill(['points' => $remove ? [] : array_map(fn ($p) => [(float) $p[0], (float) $p[1]], $dto->points), 'version' => $dto->version + 1, 'reason' => $dto->reason, 'updated_by' => $actor->id, 'crs' => 'EPSG:4326'])->save();
            activity('cemetery_mapping')->performedOn($row)->causedBy($actor)->event($remove ? 'location_unlinked' : 'location_saved')->withProperties(['municipal_id' => $tenant, 'site_id' => $siteId, 'old' => $old, 'new' => $row->points, 'reason' => $dto->reason])->log('Cemetery map location changed');

            return $row;
        }, 3);
    }
}
