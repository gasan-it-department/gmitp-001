<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Dto\DisposalCommandDto;
use App\Core\GoodsDistribution\Models\Disposal;
use App\Core\GoodsDistribution\Services\DisposalService;
use App\Core\GoodsDistribution\Services\StockLedgerService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final class TransitionDisposalAction
{
    public function __construct(private StockLedgerService $ledger, private DisposalService $service, private SaveDisposalAction $save, private UploadDisposalEvidenceAction $upload) {}

    public function execute(DisposalCommandDto $dto, ?UploadedFile $file = null): Disposal
    {
        $media = null;
        try {
            return DB::transaction(function () use ($dto, $file, &$media) {
                $m = $dto->municipalId;
                $actor = $dto->actorId;
                $data = $dto->data;
                $op = $dto->command;
                $key = $data['operation_key'];
                $hash = hash('sha256', json_encode([$actor, $op, $data, $file ? hash_file('sha256', $file->getRealPath()) : null], JSON_THROW_ON_ERROR));
                $this->ledger->lockMunicipality($m);
                $d = $dto->id ? $this->service->record($m, $dto->id, true) : Disposal::where('municipal_id', $m)->where('submission_key', $key)->lockForUpdate()->first();
                $previous = $d?->operation_history[$key] ?? null;
                $capability = match ($op) {
                    'create','update','submit' => 'prepare',
                    'approve','return' => 'approve',
                    'cancel' => ($previous['from'] ?? $d?->status) === 'draft' ? 'prepare' : 'approve',
                    'attachment' => ($previous['from'] ?? $d?->status) === 'disposed' ? 'dispose' : 'prepare',
                    'dispose' => 'dispose',
                    default => throw new \DomainException('Unknown disposal action.')
                };
                $this->service->actor($m, $actor, $capability);
                if ($previous) {
                    if ($previous['hash'] !== $hash) {
                        throw new \DomainException('This operation key was already used for different data.');
                    }

                    return $d;
                }
                if ($op === 'create') {
                    if ($d) {
                        throw new \DomainException('This submission already exists.');
                    }
                    $d = new Disposal(['municipal_id' => $m, 'status' => 'draft', 'submission_key' => $key, 'submission_hash' => $hash, 'version' => 0, 'operation_history' => [], 'created_by_user_id' => $actor]);
                } elseif (! $d || $d->version !== (int) ($data['version'] ?? -1)) {
                    throw new \DomainException('Disposal changed. Refresh and review the latest record.');
                }
                $from = $d->status;
                $before = $d->exists ? $this->snapshot($d) : [];
                if ($op === 'attachment') {
                    if ($from === 'cancelled') {
                        throw new \DomainException('Cancelled records are closed.');
                    }
                    $media = $this->upload->execute($d, $file);
                } elseif (in_array($op, ['create', 'update'], true)) {
                    $this->save->execute($d, $data);
                } else {
                    $this->transition($d, $op, $actor, $data);
                }
                $operations = [...$d->operation_history, $key => ['hash' => $hash, 'from' => $from]];
                if ($op === 'attachment' && $from === 'disposed') {
                    // Evidence is append-only: do not change the completed record or its business version.
                    Disposal::whereKey($d->id)->update(['operation_history' => json_encode($operations, JSON_THROW_ON_ERROR)]);
                } else {
                    $d->operation_history = $operations;
                    $d->version++;
                    $d->save();
                }
                $d->refresh();
                $this->ledger->audit($d, $actor, 'Disposal: '.$op, $before, [...$this->snapshot($d), 'operation_key' => $key, 'safe' => $data['safe'] ?? null, 'media_id' => $media?->id]);

                return $d;
            });
        } catch (\Throwable $e) {
            $media?->delete();
            throw $e;
        }
    }

    private function snapshot(Disposal $d): array
    {
        return [...$d->only(['reference', 'status', 'version', 'remarks', 'external_reference', 'return_reason', 'cancel_reason', 'actual_disposal_on', 'disposal_method', 'disposal_method_details', 'responsible_person', 'disposal_notes']),
            'lines' => $d->lines->map(fn ($l) => $l->only(['id', 'stock_receipt_line_id', 'item_name_snapshot', 'quantity', 'base_unit', 'reason', 'reason_details']))->values()->all()];
    }

    private function transition(Disposal $d, string $op, string $actor, array $data): void
    {
        [$allowed,$status,$stage] = match ($op) {
            'submit' => [['draft', 'returned'], 'pending', 'submitted'],
            'approve' => [['pending'], 'approved', 'approved'],
            'return' => [['pending', 'approved'], 'returned', 'returned'],
            'cancel' => [['draft', 'pending', 'approved', 'returned'], 'cancelled', 'cancelled'],
            'dispose' => [['approved'], 'disposed', 'disposed'],
        };
        if (! in_array($d->status, $allowed, true)) {
            throw new \DomainException('This action is not available in the current status.');
        }
        $batches = $this->service->lockBatches($d);
        if (in_array($op, ['submit', 'approve', 'dispose'], true)) {
            $this->service->validateLines($d, $batches, $d->lines->toArray(), false);
        }
        if ($op === 'cancel' || $op === 'return') {
            if (blank($data['reason'] ?? null)) {
                throw new \DomainException('Enter a reason.');
            }
            if ($op === 'cancel' && $d->status !== 'draft' && ! ($data['safe'] ?? false)) {
                throw new \DomainException('Confirm the goods can be released from the hold.');
            }
            $d->{$op.'_reason'} = $data['reason'];
        }
        if ($op === 'dispose') {
            $date = $data['actual_disposal_on'];
            if (! ($data['confirmed'] ?? false) || $date < $d->approved_at->toDateString() || $date > today()->toDateString()) {
                throw new \DomainException('Confirm physical disposal between approval and today.');
            }
            $d->fill(Arr::only($data, ['actual_disposal_on', 'disposal_method', 'disposal_method_details', 'responsible_person', 'disposal_notes', 'external_reference']));
            $this->service->deduct($d, $actor, $date);
        }
        $d->status = $status;
        $d->{$stage.'_by_user_id'} = $actor;
        $d->{$stage.'_at'} = now();
    }
}
