<?php

namespace App\Core\Cemetery\Actions\Maps;

use App\Core\Cemetery\Dto\Maps\MapBackgroundDto;
use App\Core\Cemetery\Models\CemeteryMapBackground;
use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Users\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StoreMapBackgroundAction
{
    public function execute(string $tenant, string $site, User $actor, MapBackgroundDto $dto): CemeteryMapBackground
    {
        abort_unless((string) $actor->municipal_id === $tenant && $actor->can('cemetery.maps.manage'), 403);
        $background = null;
        $media = null;
        try {
            return DB::transaction(function () use ($tenant, $site, $actor, $dto, &$background, &$media) {
                CemeterySite::forMunicipality($tenant)->where('status', 'active')->lockForUpdate()->findOrFail($site);
                $background = CemeteryMapBackground::create([...$dto->attributes, 'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'created_by' => $actor->id, 'active' => false, 'version' => 1]);
                if ($dto->image) {
                    $media = $background->addMedia($dto->image)->toMediaCollection('map_reference', 'local');
                }
                activity('cemetery_mapping')->performedOn($background)->causedBy($actor)->event('background_uploaded')->withProperties(['municipal_id' => $tenant, 'site_id' => $site, 'attribution' => $background->attribution])->log('Reference uploaded for preview; not activated');

                return $background;
            });
        } catch (\Throwable $e) {
            // The media row is rolled back, but its filesystem objects are not.
            if ($media) {
                app(\Spatie\MediaLibrary\Support\FileRemover\FileRemoverFactory::class)->create($media)->removeAllFiles($media);
            }
            throw $e;
        }
    }

    public function delete(string $tenant, string $site, string $id, User $actor, int $version, string $reason): void
    {
        abort_unless((string) $actor->municipal_id === $tenant && $actor->can('cemetery.maps.manage'), 403);
        DB::transaction(function () use ($tenant, $site, $id, $actor, $version, $reason) {
            CemeterySite::forMunicipality($tenant)->where('status', 'active')->lockForUpdate()->findOrFail($site);
            $background = CemeteryMapBackground::forMunicipality($tenant)->where('cemetery_site_id', $site)->lockForUpdate()->findOrFail($id);
            abort_if($background->local_only && ! app()->environment(['local', 'testing']), 403);
            abort_if($background->version !== $version, 409, 'Reference changed. Reload before deleting.');
            abort_if($background->active, 409, 'Deactivate this reference before deleting it.');
            abort_if($background->public_locator, 409, 'Withdraw this image from the public locator before deleting it.');
            abort_unless(in_array($background->format, ['image', 'geojson'], true), 422, 'Unsupported reference format.');
            activity('cemetery_mapping')->performedOn($background)->causedBy($actor)->event('background_deleted')
                ->withProperties(['municipal_id' => $tenant, 'site_id' => $site, 'format' => $background->format, 'name' => $background->name, 'file_name' => $background->getFirstMedia('map_reference')?->file_name, 'reason' => $reason])
                ->log('Uploaded map reference permanently deleted');
            $background->delete();
        });
    }

    public function activate(string $tenant, string $site, string $id, User $actor, int $version, bool $active, string $reason): void
    {
        abort_unless((string) $actor->municipal_id === $tenant && $actor->can('cemetery.maps.manage'), 403);
        DB::transaction(function () use ($tenant, $site, $id, $actor, $version, $active, $reason) {
            CemeterySite::forMunicipality($tenant)->where('status', 'active')->lockForUpdate()->findOrFail($site);
            $b = CemeteryMapBackground::forMunicipality($tenant)->where('cemetery_site_id', $site)->lockForUpdate()->findOrFail($id);
            abort_if($b->local_only && ! app()->environment(['local', 'testing']), 403);
            abort_if($b->version !== $version, 409, 'Reference changed. Reload before activating.');
            if ($active) {
                if ($b->format === 'image') {
                    $path = $b->getFirstMedia('map_reference')?->getPath();
                    if (! $path || ! is_file($path) || ! is_readable($path)) {
                        throw ValidationException::withMessages([
                            'background' => 'The background image file is unavailable on the server. Restore or upload the file again before activating it.',
                        ]);
                    }
                }
                CemeteryMapBackground::forMunicipality($tenant)->where('cemetery_site_id', $site)->where('category', $b->category)->where('active', true)->whereKeyNot($id)->update(['active' => false, 'version' => DB::raw('version + 1')]);
            }
            $b->update(['active' => $active, 'version' => $version + 1]);
            activity('cemetery_mapping')->performedOn($b)->causedBy($actor)->event('background_activation_changed')->withProperties(['municipal_id' => $tenant, 'site_id' => $site, 'active' => $active, 'reason' => $reason])->log('Map background activation changed');
        });
    }
}
