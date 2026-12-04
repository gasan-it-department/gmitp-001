<?php

namespace App\External\Api\Controllers\Cemetery\Maps;

use App\Core\Cemetery\Actions\Maps\GetCemeteryMapAction;
use App\Core\Cemetery\Actions\Maps\GetWalkingNetworkAction;
use App\Core\Cemetery\Actions\Maps\SaveMapLocationAction;
use App\Core\Cemetery\Actions\Maps\SaveWalkingNetworkAction;
use App\Core\Cemetery\Actions\Maps\StoreMapBackgroundAction;
use App\Core\Cemetery\Dto\Maps\MapBackgroundDto;
use App\Core\Cemetery\Dto\Maps\MapLocationDto;
use App\Core\Cemetery\Models\CemeteryMapBackground;
use App\Core\Cemetery\Models\CemeterySite;
use App\External\Api\Request\Cemetery\Maps\SaveMapLocationRequest;
use App\External\Api\Request\Cemetery\Maps\SaveWalkingNetworkRequest;
use App\External\Api\Request\Cemetery\Maps\StoreMapBackgroundRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class CemeteryMapController
{
    private function tenant(Request $request): string
    {
        $tenant = (string) app('municipal_id');
        abort_unless($request->user() && (string) $request->user()->municipal_id === $tenant, 403);

        return $tenant;
    }

    public function show(Request $request, string $cemetery_site_id, GetCemeteryMapAction $action)
    {
        return response()->json(['data' => $action->execute($this->tenant($request), $cemetery_site_id, $request->user()->can('cemetery.maps.manage'))])->header('Cache-Control', 'private, no-store');
    }

    public function search(Request $request, string $cemetery_site_id, GetCemeteryMapAction $action)
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'section_id' => ['nullable', 'ulid'],
            'block_id' => ['nullable', 'ulid'],
            'unmapped_only' => ['sometimes', 'boolean'],
        ]);

        return response()->json(['data' => $action->search(
            $this->tenant($request),
            $cemetery_site_id,
            $data['search'] ?? '',
            sectionId: $data['section_id'] ?? null,
            blockId: $data['block_id'] ?? null,
            unmappedOnly: (bool) ($data['unmapped_only'] ?? false),
        )])->header('Cache-Control', 'private, no-store');
    }

    public function locate(Request $request, string $cemetery_site_id, string $plot_id, GetCemeteryMapAction $action)
    {
        return response()->json(['data' => $action->locate($this->tenant($request), $cemetery_site_id, $plot_id)])->header('Cache-Control', 'private, no-store');
    }

    public function blockTargets(Request $request, string $cemetery_site_id, string $block_id, GetCemeteryMapAction $action)
    {
        return response()->json(['data' => $action->blockTargets($this->tenant($request), $cemetery_site_id, $block_id)])
            ->header('Cache-Control', 'private, no-store');
    }

    public function walkingNetwork(Request $request, string $cemetery_site_id, GetWalkingNetworkAction $action)
    {
        return response()->json(['data' => $action->execute($this->tenant($request), $cemetery_site_id)])->header('Cache-Control', 'private, no-store');
    }

    public function saveWalkingNetwork(SaveWalkingNetworkRequest $request, string $cemetery_site_id, SaveWalkingNetworkAction $action)
    {
        $network = $action->execute($this->tenant($request), $cemetery_site_id, $request->user(), $request->validated());

        return response()->json(['data' => $network])->header('Cache-Control', 'private, no-store');
    }

    public function save(SaveMapLocationRequest $request, string $cemetery_site_id, SaveMapLocationAction $action)
    {
        return response()->json(['data' => $action->execute($this->tenant($request), $cemetery_site_id, $request->user(), MapLocationDto::fromArray($request->validated()), $request->isMethod('DELETE'))]);
    }

    public function unlink(SaveMapLocationRequest $request, string $cemetery_site_id, SaveMapLocationAction $action)
    {
        return response()->json(['data' => $action->execute($this->tenant($request), $cemetery_site_id, $request->user(), MapLocationDto::fromArray($request->validated()), true)]);
    }

    public function upload(StoreMapBackgroundRequest $request, string $cemetery_site_id, StoreMapBackgroundAction $action, GetCemeteryMapAction $read)
    {
        $data = $request->safe()->only(['name', 'category', 'format', 'bounds', 'features', 'attribution', 'local_only']);
        if ($data['format'] === 'image') {
            $data['features'] = null;
        } else {
            $data['bounds'] = null;
            // Reference geometry is display-only; discard untrusted GeoJSON properties.
            $data['features'] = ['type' => 'FeatureCollection', 'features' => array_map(fn ($f) => ['type' => 'Feature', 'properties' => new \stdClass, 'geometry' => $f['geometry']], $data['features']['features'])];
        }

        return response()->json(['data' => $read->background($action->execute($this->tenant($request), $cemetery_site_id, $request->user(), new MapBackgroundDto($data, $request->file('image'))))], 201);
    }

    public function activate(Request $request, string $cemetery_site_id, string $background_id, StoreMapBackgroundAction $action)
    {
        $data = $request->validate(['version' => ['required', 'integer', 'min:1'], 'active' => ['required', 'boolean'], 'reason' => ['required', 'string', 'max:1000', 'regex:/\S/']]);
        $action->activate($this->tenant($request), $cemetery_site_id, $background_id, $request->user(), $data['version'], $data['active'], trim($data['reason']));

        return response()->json(['data' => true]);
    }

    public function destroyBackground(Request $request, string $cemetery_site_id, string $background_id, StoreMapBackgroundAction $action)
    {
        $data = $request->validate(['version' => ['required', 'integer', 'min:1'], 'reason' => ['required', 'string', 'max:1000', 'regex:/\S/']]);
        $action->delete($this->tenant($request), $cemetery_site_id, $background_id, $request->user(), $data['version'], trim($data['reason']));

        return response()->noContent();
    }

    public function file(Request $request, string $cemetery_site_id, string $background_id)
    {
        $tenant = $this->tenant($request);
        CemeterySite::forMunicipality($tenant)->findOrFail($cemetery_site_id);
        $background = CemeteryMapBackground::forMunicipality($tenant)->where('cemetery_site_id', $cemetery_site_id)->findOrFail($background_id);
        abort_if($background->local_only && ! app()->environment(['local', 'testing']), 404);
        abort_unless($background->active || $request->user()->can('cemetery.maps.manage'), 403);
        $file = $background->imageForDisplay($request->boolean('full_resolution'));
        abort_unless($file, 404);

        return Storage::disk($file['disk'])->response($file['path'], null, [
            'Content-Type' => $file['mime'],
            'Content-Length' => (string) $file['size'],
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
