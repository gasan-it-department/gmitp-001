<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Models\Disposal;
use App\Core\GoodsDistribution\Models\Program;
use App\Core\GoodsDistribution\Models\StorageLocation;
use App\Core\GoodsDistribution\Services\DisposalService;
use App\Core\GoodsDistribution\Services\DistributionReferenceService;

final class SaveDisposalAction
{
    public function __construct(private DisposalService $service, private DistributionReferenceService $refs) {}

    public function execute(Disposal $d, array $data): void
    {
        if (! in_array($d->status, ['draft', 'returned'], true)) {
            throw new \DomainException('Return this disposal before editing.');
        }
        if (! $d->exists) {
            $program = Program::where('municipal_id', $d->municipal_id)->findOrFail($data['program_id']);
            $storage = StorageLocation::where('municipal_id', $d->municipal_id)->findOrFail($data['storage_location_id']);
            $d->fill(['reference' => $this->refs->nextDisposal($d->municipal_id), 'program_id' => $program->id, 'storage_location_id' => $storage->id,
                'program_name_snapshot' => $program->name, 'storage_name_snapshot' => $storage->name]);
        } elseif ($d->program_id !== $data['program_id'] || $d->storage_location_id !== $data['storage_location_id']) {
            throw new \DomainException('Program and storage cannot change on a saved disposal.');
        }
        $d->fill(['external_reference' => $data['external_reference'] ?? null, 'remarks' => $data['remarks'] ?? null])->save();
        $rows = $data['lines'] ?? [];
        $batches = $this->service->lockBatches($d, array_column($rows, 'stock_receipt_line_id'));
        $items = $this->service->validateLines($d, $batches, $rows, $d->status === 'draft', ($data['safe'] ?? false) == true);
        $d->lines()->update(['is_active' => false]);
        $d->lines()->createMany($items);
    }
}
