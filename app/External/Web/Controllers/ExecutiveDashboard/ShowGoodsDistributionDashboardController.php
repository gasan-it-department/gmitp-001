<?php

namespace App\External\Web\Controllers\ExecutiveDashboard;

use App\Core\ExecutiveDashboard\Actions\GetGoodsDistributionDashboardAction;
use App\Core\ExecutiveDashboard\Dto\ExecutiveDashboardFiltersDto;
use App\External\Documents\GoodsDistribution\Reports\ExecutiveGoodsReport;
use Illuminate\Http\Request;
use Inertia\Inertia;

final class ShowGoodsDistributionDashboardController
{
    public function __invoke(Request $request, GetGoodsDistributionDashboardAction $action): mixed
    {
        $m = app('municipal_id');
        abort_unless($request->user()->municipal_id === $m, 403);
        $filters = $request->validate(['from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d', 'item_id' => 'nullable|ulid', 'location_id' => 'nullable|ulid', 'program_id' => 'nullable|ulid', 'barangay' => 'nullable|string|max:150']);
        $report = $action->execute(new ExecutiveDashboardFiltersDto($m, $filters));
        if ($format = $request->route('format')) {
            return (new ExecutiveGoodsReport)->download($report, app('current_municipality')->name, $format);
        }

        return Inertia::render('Executive/GoodsDistribution/Index', $report);
    }
}
