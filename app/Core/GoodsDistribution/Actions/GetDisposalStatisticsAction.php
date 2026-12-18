<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Dto\GoodsReportFiltersDto;
use Illuminate\Support\Facades\DB;

final class GetDisposalStatisticsAction
{
    public function __construct(private ReadDisposalsAction $read) {}

    public function execute(GoodsReportFiltersDto $f): ?array
    {
        if (! $this->read->ready()) {
            return null;
        }
        $q = $f->scope(DB::table('gd_disposals as d')->join('gd_disposal_lines as l', 'l.disposal_id', '=', 'd.id'), 'd', 'l')->where('l.is_active', true);
        $pending = (clone $q)->where('d.status', 'pending')->distinct()->count('d.id');
        $held = (clone $q)->whereIn('d.status', ['approved', 'returned'])->distinct()->count('d.id');
        $q->where('d.status', 'disposed')->whereBetween('d.actual_disposal_on', [$f->from, $f->to]);
        $completed = (clone $q)->distinct()->count('d.id');
        $lines = $q->selectRaw('d.program_id,l.item_id,l.base_unit,l.reason,sum(l.quantity) as quantity')->groupBy('d.program_id', 'l.item_id', 'l.base_unit', 'l.reason')->get()->all();

        return compact('pending', 'held', 'completed', 'lines');
    }
}
