<?php

namespace App\External\Web\Controllers\Cemetery;

use App\Core\Cemetery\Models\CemeteryMapBackground;
use App\Core\Cemetery\Models\CemeteryMapLocation;
use App\Core\Cemetery\Models\CemeterySite;
use App\Core\Cemetery\Models\CemeteryWalkingNetwork;
use App\Core\Cemetery\Models\Decedent;
use App\Core\Cemetery\Models\Interment;
use App\Core\Cemetery\Models\Plot;
use App\Core\Cemetery\Models\Section;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class GraveLocatorController
{
    private const NAME_SQL = "lower(coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(middle_name, '') || ' ' || coalesce(last_name, '') || ' ' || coalesce(suffix, '')), ''), memorial_name, ''))";

    private function sites()
    {
        return CemeterySite::forMunicipality(app('municipal_id'))->where('status', 'active');
    }

    private function records(Builder $sites): Builder
    {
        $tenant = app('municipal_id');

        return Interment::forMunicipality($tenant)->active()
            ->whereHas('decedent', fn ($q) => $q->forMunicipality($tenant)->where('registration_status', 'verified'))
            ->whereHas('plot', fn ($q) => $q->forMunicipality($tenant)->whereIn('cemetery_site_id', $sites->select('id')));
    }

    private function images()
    {
        return CemeteryMapBackground::forMunicipality(app('municipal_id'))->where('format', 'image')
            ->where('local_only', false)->whereIn('cemetery_site_id', $this->sites()->select('id'));
    }

    private function terms(Request $request): array
    {
        $q = trim($request->validate(['q' => ['nullable', 'string', 'max:100']])['q'] ?? '');

        return mb_strlen($q) < 2 ? [] : preg_split('/\s+/u', mb_strtolower($q), -1, PREG_SPLIT_NO_EMPTY);
    }

    private function pattern(string $term): string
    {
        return '%'.strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }

    private function search(Builder $query, array $terms): Builder
    {
        $name = self::NAME_SQL;

        return $query->whereHas('decedent', function (Builder $decedent) use ($terms, $name) {
            foreach ($terms as $term) {
                $decedent->whereRaw("$name LIKE ? ESCAPE '!'", [$this->pattern($term)]);
            }
        })->orderBy(
            Decedent::query()->selectRaw($name)->whereColumn('cemetery_decedents.id', 'cemetery_interments.decedent_id')
        )->orderBy('id');
    }

    private function publicImages(string $municipality, $siteIds)
    {
        return $this->images()->where('public_locator', true)->whereIn('cemetery_site_id', $siteIds)
            ->orderBy('category')->get()->map(fn ($b) => $b->only('name', 'bounds', 'category', 'attribution') + [
                'site_id' => $b->cemetery_site_id, 'url' => url("/$municipality/cemetery/locator/images/$b->id"),
            ]);
    }

    private function locatorWalking(array $siteIds, array $plotIds, Builder $sites): array
    {
        if (! $siteIds) {
            return [[], []];
        }

        return DB::transaction(function () use ($siteIds, $plotIds, $sites) {
            $tenant = app('municipal_id');
            $networks = CemeteryWalkingNetwork::forMunicipality($tenant)
                ->whereIn('cemetery_site_id', $siteIds)
                ->whereIn('cemetery_site_id', $sites->select('id'))
                ->sharedLock()->get(['cemetery_site_id', 'markers', 'walkways']);

            $walking = [];
            foreach ($networks as $network) {
                $walking[$network->cemetery_site_id] = [
                    'markers' => array_map(fn (array $marker) => [
                        'id' => $marker['id'], 'kind' => $marker['kind'], 'point' => $marker['point'],
                        'label' => match ($marker['kind']) {
                            'gate' => 'Main Gate',
                            'landmark' => $marker['label'],
                            default => 'Walkway access point',
                        },
                    ], $network->markers),
                    'walkways' => array_map(fn (array $path) => [
                        'start_id' => $path['start_id'], 'end_id' => $path['end_id'], 'points' => $path['points'],
                    ], $network->walkways),
                ];
            }

            $access = [];
            if ($walking && $plotIds) {
                $links = DB::table('cemetery_map_walkway_access')->where('municipal_id', $tenant)
                    ->whereIn('cemetery_site_id', array_keys($walking))->whereIn('plot_id', $plotIds)
                    ->get(['cemetery_site_id', 'plot_id', 'marker_id']);
                foreach ($links as $link) {
                    $access[$link->cemetery_site_id][$link->plot_id] = $link->marker_id;
                }
            }

            return [$walking, $access];
        });
    }

    public function index(Request $request, string $municipality)
    {
        $visible = $this->sites()->where('locator_visible', true);
        $sites = (clone $visible)->orderBy('name')->orderBy('id')->get(['id', 'name']);
        $siteIds = $sites->modelKeys();
        $terms = $this->terms($request);
        $rows = $terms ? $this->search($this->records(clone $visible), $terms)
            ->with(['decedent', 'plot.parent', 'plot.block.section', 'plot.cemeterySite' => fn ($q) => $q
                ->forMunicipality(app('municipal_id'))->where('status', 'active')->where('locator_visible', true)])
            ->limit(26)->get() : collect();

        $page = $rows->take(25)->filter(fn ($r) => $r->decedent && $r->plot?->cemeterySite);
        $plotIds = $page->map(fn (Interment $record) => $record->plot->parent_plot_id ?? $record->plot_id)->unique()->values()->all();
        $locations = $this->locations($siteIds);
        [$walking, $access] = $this->locatorWalking($siteIds, $plotIds, clone $visible);
        $results = $page->map(function (Interment $record) use ($locations, $access) {
            $site = $record->plot->cemeterySite;

            return $this->publicPlace($record, $site, $locations[$site->id] ?? [], $access[$site->id] ?? []) + ['site_id' => $site->id];
        })->values();
        $images = $this->publicImages($municipality, $siteIds);

        return Inertia::render('Cemetery/Public/GraveLocator', ['municipality' => $municipality, 'results' => $results,
            'available' => $sites->isNotEmpty(), 'images' => $images, 'walkingBySite' => (object) $walking,
            'cemeteries' => $this->publicCemeteries($sites, $locations),
            'streetMap' => config('cemetery.locator_streets'),
            'viewBounds' => config('cemetery.locator_view_bounds', [])[$municipality] ?? null,
            'q' => $request->query('q', ''), 'more' => $rows->count() > 25])
            ->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function image(string $municipality, string $image)
    {
        $media = $this->images()->where('public_locator', true)->whereIn('cemetery_site_id', $this->sites()->where('locator_visible', true)->select('id'))->findOrFail($image)->getFirstMedia('map_reference');
        abort_unless($media, 404);
        $original = $media->getPath();
        abort_unless(is_file($original), 404);

        $headers = ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff'];
        $conversion = CemeteryMapBackground::LOCATOR_CONVERSION;
        if ($media->hasGeneratedConversion($conversion)) {
            $optimized = $media->getPath($conversion);
            if (is_file($optimized) && filesize($optimized) < $media->size) {
                return response()->file($optimized, $headers + ['Content-Type' => 'image/webp']);
            }
        }

        return response()->file($original, $headers);
    }

    private function staffSite(Request $request, string $site)
    {
        abort_unless((string) $request->user()->municipal_id === (string) app('municipal_id'), 403);

        return $this->sites()->findOrFail($site);
    }

    private function candidates(string $site)
    {
        return $this->records($this->sites()->whereKey($site))
            ->with('decedent', 'plot.parent', 'plot.block.section');
    }

    private function locationTargets(Plot $plot): array
    {
        return ['plot' => $plot->parent_plot_id ?? $plot->id, 'block' => $plot->block_id, 'section' => $plot->block?->section_id];
    }

    private function locations(array $siteIds): array
    {
        if (! $siteIds) {
            return [];
        }
        $locations = CemeteryMapLocation::forMunicipality(app('municipal_id'))->whereIn('cemetery_site_id', $siteIds)
            ->get(['cemetery_site_id', 'kind', 'section_id', 'block_id', 'plot_id', 'points']);
        $index = [];
        foreach ($locations as $loc) {
            $kind = $loc->kind;
            if ($kind === 'site') {
                $index[$loc->cemetery_site_id]['boundary'] = $loc->points;
            } elseif (in_array($kind, ['plot', 'block', 'section'], true)) {
                $index[$loc->cemetery_site_id][$kind][$loc->{$kind.'_id'}] = $loc->points;
            }
        }

        return $index;
    }

    private function publicCemeteries(Collection $sites, array $locations): array
    {
        if ($sites->isEmpty()) {
            return [];
        }

        $tenant = app('municipal_id');
        $siteIds = $sites->modelKeys();
        $mapped = CemeteryMapLocation::forMunicipality($tenant)->whereIn('cemetery_site_id', $siteIds);
        $plots = Plot::forMunicipality($tenant)->whereIn('cemetery_site_id', $siteIds)
            ->whereNull('parent_plot_id')
            ->whereIn('id', (clone $mapped)->where('kind', 'plot')->whereJsonLength('points', 1)->select('plot_id'))
            ->with([
                'block' => fn ($q) => $q->forMunicipality($tenant)->select('id', 'name', 'section_id'),
                'block.section' => fn ($q) => $q->forMunicipality($tenant)->select('id', 'cemetery_site_id', 'name'),
            ])
            ->get(['id', 'cemetery_site_id', 'block_id', 'name'])->groupBy('cemetery_site_id');
        $sections = Section::forMunicipality($tenant)->whereIn('cemetery_site_id', $siteIds)
            ->whereIn('id', $mapped->where('kind', 'section')->select('section_id'))
            ->get(['id', 'cemetery_site_id', 'name'])->groupBy('cemetery_site_id');

        return $sites->map(function (CemeterySite $site) use ($locations, $plots, $sections) {
            $saved = $locations[$site->id] ?? [];

            return [
                'id' => $site->id,
                'name' => $site->name,
                'boundary' => $saved['boundary'] ?? [],
                'sections' => $sections->get($site->id, collect())->map(fn (Section $section) => [
                    'label' => $section->name,
                    'points' => $saved['section'][$section->id] ?? [],
                ])->filter(fn ($section) => $section['points'] !== [])->values()->all(),
                'pins' => $plots->get($site->id, collect())->map(function (Plot $plot) use ($saved) {
                    $points = $saved['plot'][$plot->id] ?? [];
                    $section = $plot->block?->section;

                    return count($points) === 1 ? [
                        'point' => $points[0],
                        'label' => implode(' / ', array_filter($section?->cemetery_site_id === $plot->cemetery_site_id
                            ? [$section->name, $plot->block->name, $plot->name]
                            : [$plot->name])),
                    ] : null;
                })->filter()->values()->all(),
            ];
        })->all();
    }

    private function publicPlace(Interment $record, CemeterySite $site, array $locations, array $access): array
    {
        $d = $record->decedent;
        $p = $record->plot;
        $points = [];
        $precision = 'Not mapped';
        $accessId = null;
        foreach ($this->locationTargets($p) as $kind => $id) {
            if (! $id) {
                continue;
            }
            if (empty($locations[$kind][$id])) {
                continue;
            }
            $points = $locations[$kind][$id];
            $precision = $kind === 'plot' ? ($p->parent_plot_id ? 'Apartment location' : 'Plot location') : ucfirst($kind).' area only';
            if ($kind === 'plot' && count($points) === 1) {
                $accessId = $access[$id] ?? null;
            }
            break;
        }

        return ['name' => trim(implode(' ', array_filter([$d->first_name, $d->middle_name, $d->last_name, $d->suffix]))) ?: ($d->memorial_name ?? ''),
            'birth' => $d->date_of_birth?->format('Y-m-d'), 'death' => $d->date_of_death?->format('Y-m-d'),
            'site' => $site->name, 'section' => $p->block?->section?->name, 'block' => $p->block?->name,
            'apartment' => $p->parent?->name, 'plot' => $p->slot_label ?? $p->name, 'precision' => $precision, 'points' => $points,
            'walkway_access_id' => $accessId];
    }

    public function review(Request $request, string $municipality, string $site)
    {
        $s = $this->staffSite($request, $site);
        $terms = $this->terms($request);
        $locations = $this->locations([$site])[$site] ?? [];
        $matches = $terms ? $this->search($this->candidates($site), $terms)->limit(26)->get() : collect();
        $page = $matches->take(25);
        $plotIds = $page->map(fn (Interment $r) => $r->plot->parent_plot_id ?? $r->plot_id)->unique()->all();
        [$walking, $access] = $this->locatorWalking([$site], $plotIds, $this->sites());
        $rows = $page->map(fn ($r) => ['id' => $r->id, 'preview' => $this->publicPlace($r, $s, $locations, $access[$site] ?? [])]);
        $pins = $locations['plot'] ?? [];
        $total = $mapped = 0;
        $this->candidates($site)->withOnly('plot:id,parent_plot_id')->chunkById(500, function ($records) use (&$total, &$mapped, $pins) {
            foreach ($records as $r) {
                $total++;
                $mapped += ! empty($pins[$r->plot->parent_plot_id ?? $r->plot_id]) ? 1 : 0;
            }
        });

        $images = $this->images()->where('cemetery_site_id', $site)
            ->where(fn ($q) => $q->where('active', true)->orWhere('public_locator', true))
            ->orderBy('category')->orderBy('name')
            ->get(['id', 'name', 'category', 'public_locator', 'active', 'attribution', 'bounds']);

        return Inertia::render('Cemetery/Public/LocatorReview', [
            'municipality' => $municipality,
            'site' => $site,
            'siteName' => $s->name,
            'rows' => $rows,
            'q' => trim((string) $request->query('q', '')),
            'more' => $matches->count() > 25,
            'summary' => compact('total', 'mapped'),
            'visible' => (bool) $s->locator_visible,
            'previewWalking' => $walking[$site] ?? null,
            'publishedImages' => $images->filter(fn (CemeteryMapBackground $image) => $image->public_locator)
                ->map(fn (CemeteryMapBackground $image) => $image->only('name', 'bounds', 'category', 'attribution') + [
                    'site_id' => $site,
                    'url' => route('cemetery-sites.map.background.file', [
                        'cemetery_site_id' => $site, 'background_id' => $image->id, 'municipality' => $municipality,
                    ]),
                ])->values(),
            'images' => $images->map(fn (CemeteryMapBackground $image) => $image->only('id', 'name', 'category', 'public_locator', 'active')),
        ]);
    }

    public function publish(Request $request, string $municipality, string $site)
    {
        $s = $this->staffSite($request, $site);
        $s->locator_visible = true;
        $s->save();

        return back();
    }

    public function withdraw(Request $request, string $municipality, string $site)
    {
        $this->staffSite($request, $site);
        $this->sites()->whereKey($site)->update(['locator_visible' => false]);

        return back();
    }

    public function setImage(Request $request, string $municipality, string $site, string $image)
    {
        $this->staffSite($request, $site);
        $request->validate(['publish' => 'required|boolean']);
        DB::transaction(function () use ($request, $site, $image) {
            $this->sites()->lockForUpdate()->findOrFail($site);
            $q = $this->images()->where('cemetery_site_id', $site);
            $b = (clone $q)->lockForUpdate()->findOrFail($image);
            if ($request->boolean('publish')) {
                abort_unless($b->active, 409, 'Activate this reference before publishing.');
                $q->where('category', $b->category)->where('public_locator', true)->update(['public_locator' => false]);
            }
            $b->update(['public_locator' => $request->boolean('publish')]);
        });

        return back();
    }
}
