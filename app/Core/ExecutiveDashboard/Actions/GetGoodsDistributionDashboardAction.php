<?php

namespace App\Core\ExecutiveDashboard\Actions;

use App\Core\ExecutiveDashboard\Dto\ExecutiveDashboardFiltersDto;
use App\Core\GoodsDistribution\Actions\GetDisposalStatisticsAction;
use App\Core\GoodsDistribution\Actions\GetDistributionStatisticsAction;
use App\Core\GoodsDistribution\Actions\GetGoodsReportOptionsAction;
use App\Core\GoodsDistribution\Actions\GetInventorySummaryAction;
use App\Core\GoodsDistribution\Dto\GoodsReportFiltersDto;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class GetGoodsDistributionDashboardAction
{
    public function __construct(private GetInventorySummaryAction $inventory, private GetDistributionStatisticsAction $distribution, private GetDisposalStatisticsAction $disposals, private GetGoodsReportOptionsAction $options) {}

    public function execute(ExecutiveDashboardFiltersDto $input): array
    {
        return DB::transaction(function () use ($input) {
            if (DB::getDriverName() === 'pgsql' && DB::transactionLevel() === 1) {
                DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
            }
            $f = $input->filters;
            $filters = new GoodsReportFiltersDto($input->municipalId, $f['from'] ?? today()->startOfYear()->toDateString(), $f['to'] ?? today()->toDateString(), $f['program_id'] ?? null, $f['location_id'] ?? null, $f['item_id'] ?? null, $f['barangay'] ?? null);
            $options = $this->options->execute($input->municipalId);
            foreach (['program_id' => 'programs', 'location_id' => 'storage_locations', 'item_id' => 'items'] as $key => $list) {
                if (isset($f[$key]) && ! isset($options[$list][$f[$key]])) {
                    abort(404);
                }
            }
            if ($filters->from > $filters->to) {
                throw ValidationException::withMessages(['from' => 'Start date must not follow end date.']);
            }

            return ['filters' => [...$f, 'from' => $filters->from, 'to' => $filters->to], 'options' => $options, 'asOf' => now()->toIso8601String(), 'today' => today()->toDateString(), 'inventory' => $this->inventory->execute($filters), 'distribution' => $this->distribution->execute($filters), 'disposals' => $this->disposals->execute($filters)];
        });
    }
}
