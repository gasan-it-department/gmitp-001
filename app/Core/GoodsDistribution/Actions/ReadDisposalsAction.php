<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Enums\DisposalMethod;
use App\Core\GoodsDistribution\Enums\DisposalReason;
use App\Core\GoodsDistribution\Enums\DisposalStatus;
use App\Core\GoodsDistribution\Models\Disposal;
use App\Core\GoodsDistribution\Models\Program;
use App\Core\GoodsDistribution\Models\StorageLocation;
use App\Core\GoodsDistribution\Services\DisposalService;
use App\Core\GoodsDistribution\Services\StockLedgerService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Activitylog\Models\Activity;

final class ReadDisposalsAction
{
    public function __construct(private DisposalService $service, private StockLedgerService $ledger) {}

    public function ready(): bool
    {
        return Schema::hasTable('gd_disposals') && Schema::hasTable('gd_disposal_lines') && Schema::hasColumn('gd_stock_movements', 'disposal_line_id');
    }

    public function options(string $m): array
    {
        return ['programs' => Program::where('municipal_id', $m)->orderBy('name')->get(['id', 'name'])->toArray(),
            'locations' => StorageLocation::where('municipal_id', $m)->orderBy('name')->get(['id', 'name'])->toArray(),
            'statuses' => array_column(DisposalStatus::cases(), 'value'), 'methods' => array_column(DisposalMethod::cases(), 'value'), 'reasons' => array_column(DisposalReason::cases(), 'value')];
    }

    public function listing(string $m, array $filters): array
    {
        $q = Disposal::where('municipal_id', $m)->with('creator:id,first_name,last_name')->withCount('lines');
        foreach (['program_id', 'storage_location_id', 'status'] as $field) {
            if (filled($filters[$field] ?? null)) {
                $q->where($field, $filters[$field]);
            }
        }
        if ($filters['reason'] ?? null) {
            $q->whereHas('lines', fn ($l) => $l->where('reason', $filters['reason']));
        }
        if ($filters['from'] ?? null) {
            $q->whereDate('created_at', '>=', $filters['from']);
        }
        if ($filters['to'] ?? null) {
            $q->whereDate('created_at', '<=', $filters['to']);
        }
        if ($term = trim($filters['search'] ?? '')) {
            $term = '%'.mb_strtolower($term).'%';
            $q->where(fn ($q) => $q->whereRaw('lower(reference) like ?', [$term])->orWhereRaw('lower(external_reference) like ?', [$term])->orWhereRaw('lower(program_name_snapshot) like ?', [$term])->orWhereHas('lines', fn ($l) => $l->whereRaw('lower(item_name_snapshot) like ?', [$term])));
        }
        $page = $q->latest()->orderByDesc('id')->paginate(20);

        return ['data' => $page->getCollection()->map(fn ($d) => [...$d->only(['id', 'reference', 'program_name_snapshot', 'storage_name_snapshot', 'status', 'lines_count', 'actual_disposal_on']), 'created' => $d->created_at->toDateString(), 'creator' => trim($d->creator?->first_name.' '.$d->creator?->last_name)])->all(), 'total' => $page->total(), 'page' => $page->currentPage(), 'last' => $page->lastPage()];
    }

    public function batches(string $m, array $f): array
    {
        $own = null;
        if ($f['disposal_id'] ?? null) {
            $d = $this->service->record($m, $f['disposal_id']);
            if (in_array($d->status, DisposalStatus::HELD, true)) {
                $own = $d->id;
            }
        }
        $balance = DB::table('gd_stock_movements')->where('municipal_id', $m)->selectRaw('stock_receipt_line_id, sum(quantity) as balance')->groupBy('stock_receipt_line_id');
        $q = DB::table('gd_stock_receipt_lines as b')->join('gd_stock_receipts as r', 'b.stock_receipt_id', '=', 'r.id')
            ->join('gd_items as i', 'i.id', '=', 'b.item_id')->joinSub($balance, 'balances', 'balances.stock_receipt_line_id', '=', 'b.id')
            ->leftJoinSub($this->ledger->reservationQuery($m), 'held', 'held.stock_receipt_line_id', '=', 'b.id')
            ->leftJoin('gd_disposal_lines as own', fn ($j) => $j->on('own.stock_receipt_line_id', '=', 'b.id')->where('own.is_active', true)->where('own.disposal_id', $own))
            ->where('b.municipal_id', $m)->where('r.municipal_id', $m)->where('i.municipal_id', $m)
            ->where('r.status', 'posted')->where('b.program_id', $f['program_id'])->where('r.storage_location_id', $f['storage_location_id'])
            ->select('b.id as stock_receipt_line_id', 'b.base_unit', 'b.item_name_snapshot', 'b.expires_on', 'b.batch_reference as batch_reference_snapshot', 'r.source_name_snapshot', 'r.receipt_number as receipt_reference_snapshot', 'i.code as item_code_snapshot', 'balances.balance')
            ->selectRaw('balances.balance - coalesce(held.quantity,0) + coalesce(own.quantity,0) as disposable');
        if ($term = trim($f['search'] ?? '')) {
            $q->where(function ($q) use ($term) {
                foreach (['b.item_name_snapshot', 'i.code', 'r.receipt_number', 'b.batch_reference', 'r.source_name_snapshot'] as $col) {
                    $q->orWhereRaw("lower($col) like ?", ['%'.mb_strtolower($term).'%']);
                }
            });
        }
        if (isset($f['ids'])) {
            return $q->whereIn('b.id', $f['ids'])->get()->keyBy('stock_receipt_line_id')->all();
        }

        return DB::query()->fromSub($q, 'stock')->where('disposable', '>', 0)->orderBy('item_name_snapshot')->orderBy('stock_receipt_line_id')->simplePaginate(20)->toArray();
    }

    public function details(Disposal $d): array
    {
        $d->load('lines');
        $balances = $this->batches($d->municipal_id, ['program_id' => $d->program_id, 'storage_location_id' => $d->storage_location_id, 'disposal_id' => $d->id, 'ids' => $d->lines->pluck('stock_receipt_line_id')->all()]);
        $history = Activity::where('subject_type', $d->getMorphClass())->where('subject_id', $d->id)->with('causer')->orderByDesc('id')->get();

        return ['record' => [...$d->attributesToArray(), 'lines' => $d->lines->map(function ($l) use ($balances) {
            $b = $balances[$l->stock_receipt_line_id] ?? null;

            return [...$l->toArray(), 'balance' => $b?->balance, 'disposable' => $b?->disposable];
        })->all()],
            'attachments' => $d->getMedia('disposal_evidence')->map(fn ($file) => $file->only(['id', 'name', 'created_at']))->values(),
            'history' => $history->map(fn ($event) => ['id' => $event->id, 'description' => $event->description, 'actor' => trim($event->causer?->first_name.' '.$event->causer?->last_name), 'date' => $event->created_at->toIso8601String(), 'before' => $event->properties['before'] ?? [], 'after' => $event->properties['after'] ?? []])];
    }
}
