<?php

namespace App\Core\GoodsDistribution\Services;

use App\Core\GoodsDistribution\Enums\DisposalReason;
use App\Core\GoodsDistribution\Enums\DisposalStatus;
use App\Core\GoodsDistribution\Enums\MovementType;
use App\Core\GoodsDistribution\Models\Disposal;
use App\Core\GoodsDistribution\Models\StockMovement;
use App\Core\GoodsDistribution\Models\StockReceipt;
use App\Core\GoodsDistribution\Models\StockReceiptLine;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;

final class DisposalService
{
    public function __construct(private StockLedgerService $ledger, private StockQuantityService $qty, private DistributionRequestService $requests) {}

    public function actor(string $tenant, string $user, string $capability): void
    {
        $actor = $this->requests->actor($tenant, $user, 'goods_distribution.disposals.'.$capability);
        if ($actor->deactivated_at || ! $actor->can('goods_distribution.disposals.view')) {
            throw new AuthorizationException;
        }
    }

    public function record(string $tenant, string $id, bool $lock = false): Disposal
    {
        return Disposal::where('municipal_id', $tenant)->whereKey($id)->when($lock, fn ($q) => $q->lockForUpdate())->firstOrFail();
    }

    // Municipality and disposal are already locked. Include removed batches when correcting a held record.
    public function lockBatches(Disposal $d, array $newIds = []): Collection
    {
        $ids = $d->lines()->pluck('stock_receipt_line_id')->merge($newIds)->unique()->values();
        $query = StockReceiptLine::where('municipal_id', $d->municipal_id)->whereIn('id', $ids);
        StockReceipt::where('municipal_id', $d->municipal_id)->whereIn('id', (clone $query)->select('stock_receipt_id'))->orderBy('id')->lockForUpdate()->get();
        $batches = $query->with(['receipt', 'item'])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        if ($batches->count() !== $ids->count()) {
            throw new \DomainException('Invalid warehouse batch.');
        }
        $d->setRelation('lines', $d->lines()->reorder('id')->lockForUpdate()->get()->sortBy('line_number')->values());

        return $batches;
    }

    public function validateLines(Disposal $d, Collection $batches, array $rows, bool $draft, bool $safe = false): array
    {
        $old = $d->lines->keyBy('stock_receipt_line_id');
        $held = in_array($d->status, DisposalStatus::HELD, true);
        if (! $draft && ! $rows) {
            throw new \DomainException('Add at least one disposal batch.');
        }
        $lines = [];
        foreach ($rows as $row) {
            $id = $row['stock_receipt_line_id'];
            $b = $batches->get($id);
            if (! $b || $b->program_id !== $d->program_id || $b->receipt->storage_location_id !== $d->storage_location_id || $b->receipt->status !== 'posted') {
                throw new \DomainException('Select a posted batch from this program and warehouse.');
            }
            if (isset($lines[$id])) {
                throw new \DomainException('Use each batch only once.');
            }
            $amount = isset($row['quantity']) ? $this->qty->parse((string) $row['quantity'], $b->base_unit) : null;
            if ((! $draft || $amount !== null) && $amount < 1) {
                throw new \DomainException('Enter a positive quantity for every batch.');
            }
            $reason = $row['reason'] ?? null;
            if ((! $draft || $reason !== null) && ! DisposalReason::tryFrom($reason ?? '')) {
                throw new \DomainException('Select a disposal reason.');
            }
            if (! $draft && $reason === 'other' && blank($row['reason_details'] ?? null)) {
                throw new \DomainException('Explain the other disposal reason.');
            }
            $own = $held && $old->has($id) ? $this->qty->parse($old[$id]->quantity, $b->base_unit) : 0;
            $free = $this->ledger->balance($b) - $this->ledger->reserved($b) + $own;
            if (! $draft && $amount > $free) {
                throw new \DomainException("Not enough unreserved stock for {$b->item_name_snapshot}, receipt {$b->receipt->receipt_number}.");
            }
            $lines[$id] = ['municipal_id' => $d->municipal_id, 'item_id' => $b->item_id, 'stock_receipt_line_id' => $id, 'line_number' => count($lines) + 1,
                'item_name_snapshot' => $b->item_name_snapshot, 'item_code_snapshot' => $b->item->code, 'receipt_reference_snapshot' => $b->receipt->receipt_number,
                'batch_reference_snapshot' => $b->batch_reference, 'source_name_snapshot' => $b->receipt->source_name_snapshot, 'expires_on' => $b->expires_on?->toDateString(),
                'base_unit' => $b->base_unit, 'quantity' => $amount === null ? null : $this->qty->format($amount), 'reason' => $reason, 'reason_details' => $row['reason_details'] ?? null];
        }
        if ($held && ! $safe) {
            foreach ($old as $id => $line) {
                if ($this->qty->parse($lines[$id]['quantity'] ?? '0', $line->base_unit) < $this->qty->parse($line->quantity, $line->base_unit)) {
                    throw new \DomainException('Confirm the condition of the goods before releasing any held quantities.');
                }
            }
        }

        return array_values($lines);
    }

    public function deduct(Disposal $d, string $actor, string $date): void
    {
        foreach ($d->lines as $line) {
            StockMovement::create(['municipal_id' => $d->municipal_id, 'type' => MovementType::Disposal->value, 'quantity' => '-'.$line->quantity, 'base_unit' => $line->base_unit,
                'stock_receipt_line_id' => $line->stock_receipt_line_id, 'disposal_line_id' => $line->id, 'operation_key' => 'disposal:'.$line->id,
                'actor_user_id' => $actor, 'posted_at' => now(), 'occurred_on' => $date, 'reference' => $d->reference, 'reason' => $line->reason]);
        }
    }
}
