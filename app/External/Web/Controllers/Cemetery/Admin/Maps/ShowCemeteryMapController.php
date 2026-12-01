<?php

namespace App\External\Web\Controllers\Cemetery\Admin\Maps;

use App\Core\Cemetery\Enums\CemeterySiteStatus;
use App\Core\Cemetery\Models\CemeterySite;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ShowCemeteryMapController
{
    public function __invoke(Request $request, string $municipality, string $cemetery_site_id)
    {
        $tenant = (string) app('municipal_id');
        abort_unless((string) $request->user()->municipal_id === $tenant, 403);
        $site = CemeterySite::forMunicipality($tenant)->findOrFail($cemetery_site_id);

        return Inertia::render('Cemetery/Admin/Maps/CemeteryMap', [
            'site' => $site->only('id', 'name', 'status'),
            'municipality' => app('current_municipality')->only('id', 'slug', 'name'),
            'canManage' => $site->status === CemeterySiteStatus::ACTIVE && $request->user()->can('cemetery.maps.manage'),
        ]);
    }
}
