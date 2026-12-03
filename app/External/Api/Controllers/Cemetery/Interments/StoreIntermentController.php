<?php

namespace App\External\Api\Controllers\Cemetery\Interments;

use App\Core\Cemetery\Actions\GetAvailablePlotsAction;
use App\Core\Cemetery\Actions\RecordIntermentAction;
use App\Core\Cemetery\Dto\IntermentDto;
use App\External\Api\Request\Cemetery\CreateIntermentRequest;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

/**
 * Mutation endpoint for "assign decedent to a slot" (REQ-3.1, FR-6). Thin HTTP
 * boundary: validate the API CreateIntermentRequest, build the DTO, run
 * RecordIntermentAction (which atomically creates the interment row and updates
 * plot occupancy under a pessimistic lock), then redirect to the correct
 * operational surface.
 */
class StoreIntermentController extends Controller
{
    public function __construct(
        private RecordIntermentAction $recordInterment,
        private GetAvailablePlotsAction $getAvailablePlots,
    ) {}

    public function __invoke(CreateIntermentRequest $request): RedirectResponse
    {
        $municipality = app('current_municipality');
        $validated = $request->validated();
        $siteId = $validated['cemetery_site_id'] ?? null;

        $interment = $this->recordInterment->execute(
            IntermentDto::fromRequest($validated)
        );

        if ($siteId && ! empty($validated['record_another']) && $this->getAvailablePlots->contains($interment->municipal_id, $siteId, $interment->plot_id)) {
            return redirect()->route('cemetery.admin.sites.interments.create.page', [
                'municipality' => $municipality->slug,
                'cemetery_site_id' => $siteId,
                'plot_id' => $interment->plot_id,
            ])->with('success', 'Interment recorded. You can add another burial to this plot.');
        }

        if ($siteId) {
            return redirect()->route('cemetery.admin.sites.plots.profile.page', [
                'municipality' => $municipality->slug,
                'cemetery_site_id' => $siteId,
                'plot_id' => $interment->plot_id,
            ])->with('success', 'Interment recorded successfully. Add a leaseholder from this Plot Profile when ready.');
        }

        return redirect()->route('cemetery.admin.decedents.profile.page', [
            'municipality' => $municipality->slug,
            'decedent_id' => $interment->decedent_id,
        ])->with('success', 'Decedent successfully assigned to the selected plot.');
    }
}
