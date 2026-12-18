<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Models\StockReceipt;
use App\Core\GoodsDistribution\Services\DistributionRequestService;
use App\Core\GoodsDistribution\Services\StockLedgerService;
use Illuminate\Support\Facades\DB;

final class UpdateReceiptDateAction
{
    public function __construct(private StockLedgerService $ledger, private DistributionRequestService $access) {}

    public function execute(string $municipalId, string $id, string $actorId, array $data): StockReceipt
    {
        return DB::transaction(function () use ($municipalId, $id, $actorId, $data) {
            $this->ledger->lockMunicipality($municipalId);
            $r = $this->ledger->receipt($municipalId, $id);
            $old = $r->received_on?->toDateString();
            $this->access->actor($municipalId, $actorId, 'goods_distribution.inventory.'.($old ? 'adjust' : 'manage'));
            if ($r->status !== 'posted' || $r->kind !== 'receipt') {
                throw new \DomainException('Only posted deliveries can have their date updated.');
            }
            if ($old !== $data['previous_date']) {
                throw new \DomainException('The received date changed. Refresh this receipt first.');
            }
            $date = $data['received_on'];
            if ($old === $date) {
                throw new \DomainException('Choose a different date.');
            }
            if ($old && blank($data['reason'] ?? null)) {
                throw new \DomainException('Explain the date correction.');
            }
            $firstUse = DB::table('gd_stock_movements')->where('municipal_id', $municipalId)->whereIn('stock_receipt_line_id', $r->lines()->select('gd_stock_receipt_lines.id')->reorder())->where('type', '!=', 'receipt')->min('occurred_on');
            if ($firstUse && $date > $firstUse) {
                throw new \DomainException("Received date cannot follow the first stock activity on $firstUse.");
            }
            $r->update(['received_on' => $date]);
            $this->ledger->audit($r, $actorId, $old ? 'Corrected stock receipt date' : 'Confirmed stock receipt date', ['received_on' => $old], ['received_on' => $date, 'reason' => $data['reason'] ?? null]);

            return $r;
        });
    }
}
