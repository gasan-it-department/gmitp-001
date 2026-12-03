<?php

namespace App\External\Web\Controllers\Cemetery\Admin\Interments;

use App\Core\Cemetery\Actions\GetAvailablePlotsAction;
use App\Core\Cemetery\Actions\Interments\ListReadyUnassignedDecedentsAction;
use App\Core\Cemetery\Actions\Sites\GetCemeterySiteAction;
use App\Core\Cemetery\Enums\PlotTypes;
use App\Core\Cemetery\Models\Plot;
use App\External\Api\Resources\Cemetery\Interments\ReadyDecedentOptionResource;
use App\External\Api\Resources\Cemetery\PlotListResource;
use App\External\Api\Resources\Cemetery\Sites\CemeterySiteResource;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class CreateSiteIntermentController extends Controller
{
    public function __construct(
        private GetCemeterySiteAction $getCemeterySite,
        private ListReadyUnassignedDecedentsAction $listReadyUnassignedDecedents,
        private GetAvailablePlotsAction $getAvailablePlots,
    ) {}

    public function __invoke(Request $request, string $municipality, string $cemetery_site_id): Response|RedirectResponse
    {
        $municipalId = app('municipal_id');
        $site = $this->getCemeterySite->execute($municipalId, $cemetery_site_id, activeOnly: true);
        $plotId = $request->query('plot_id');
        abort_unless($plotId === null || (is_string($plotId) && Str::isUlid($plotId)), 404);
        $targetPlot = $plotId === null ? null : $this->getAvailablePlots->find($municipalId, $site->id, $plotId);

        if ($plotId !== null && $targetPlot === null) {
            abort_unless(Plot::forMunicipality($municipalId)->where('cemetery_site_id', $site->id)->whereKey($plotId)->exists(), 404);

            return redirect()->route('cemetery.admin.sites.plots.profile.page', [$municipality, $site->id, $plotId])
                ->with('error', 'This plot or niche is no longer available for interment.');
        }

        $sections = $targetPlot ? collect() : $site->sections()->forMunicipality($municipalId)->orderBy('name')->orderBy('id')->get(['id', 'name']);
        $requestedSectionId = $request->query('section_id');
        $section = match (true) {
            $requestedSectionId === null && $sections->count() === 1 => $sections->first(),
            is_string($requestedSectionId) => $sections->firstWhere('id', '===', $requestedSectionId),
            default => null,
        };

        return Inertia::render('Cemetery/Admin/Interments/Create/CreateSiteInterment', [
            'municipality' => app('current_municipality'),
            'site' => CemeterySiteResource::make($site)->resolve(),
            'decedents' => fn () => ReadyDecedentOptionResource::collection(
                $this->listReadyUnassignedDecedents->execute($municipalId)
            )->resolve(),
            'target_plot' => $targetPlot ? PlotListResource::make($targetPlot)->resolve() : null,
            'sections' => $sections,
            'section_id' => $section?->id,
            'blocks' => fn () => $section?->blocks()->forMunicipality($municipalId)->orderBy('name')->orderBy('id')->get(['id', 'name']) ?? [],
            'available_plots' => fn () => $section === null ? [] : PlotListResource::collection(
                $this->getAvailablePlots->execute($municipalId, $site->id, $section->id)
            )->resolve(),
            'type_options' => PlotTypes::toOptions(),
            'preselected_decedent_id' => $request->query('decedent_id'),
        ]);
    }
}
