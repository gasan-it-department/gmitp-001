<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Dto\GoodsReportFiltersDto;
use App\Core\GoodsDistribution\Dto\InventoryFiltersDto;
use Illuminate\Support\Facades\DB;

final class GetInventorySummaryAction
{
    public function __construct(private ReadGoodsInventoryAction $inventory) {}

    public function execute(GoodsReportFiltersDto $f): array
    {
        $stock = $this->inventory->inventory($f->municipalId, new InventoryFiltersDto(['program_id' => $f->programId, 'location_id' => $f->locationId]), false, $f->itemId ? [$f->itemId] : [])
            ->map(fn ($row) => $row->only(['id', 'name', 'code', 'base_unit', 'balance', 'reserved', 'available', 'with_staff']))->values()->all();
        $batches = $f->scope(DB::table('gd_stock_receipts as r')->join('gd_stock_receipt_lines as l', 'l.stock_receipt_id', '=', 'r.id'), 'r', 'l', 'l')->where('r.status', 'posted');
        $pendingDates = (clone $batches)->whereNull('r.received_on')->where('r.kind', 'receipt')->distinct()->count('r.id');
        $received = (clone $batches)->whereBetween('r.received_on', [$f->from, $f->to])->where('r.kind', 'receipt')
            ->selectRaw('l.program_id,l.item_id,l.base_unit,sum(l.quantity) as quantity')->groupBy('l.program_id', 'l.item_id', 'l.base_unit')->get()->all();
        $expiry = $batches->join('gd_stock_movements as m', 'm.stock_receipt_line_id', '=', 'l.id')->where('m.municipal_id', $f->municipalId)
            ->where('l.expires_on', '<=', today()->addDays(30)->toDateString())
            ->selectRaw('l.id,l.item_id,l.program_id,l.base_unit,l.expires_on,r.receipt_number,l.batch_reference,r.storage_location_id,sum(m.quantity) as quantity')
            ->groupBy('l.id', 'l.item_id', 'l.program_id', 'l.base_unit', 'l.expires_on', 'r.receipt_number', 'l.batch_reference', 'r.storage_location_id')
            ->havingRaw('sum(m.quantity)>0')->orderBy('l.expires_on')->get()->all();

        return compact('pendingDates','stock','received','expiry');
    }
}
