<?php

namespace App\External\Api\Controllers\GoodsDistribution;

use App\Core\GoodsDistribution\Actions\ReadDisposalsAction;
use App\Core\GoodsDistribution\Actions\TransitionDisposalAction;
use App\Core\GoodsDistribution\Dto\DisposalCommandDto;
use App\Core\GoodsDistribution\Services\DisposalService;
use App\External\Api\Request\GoodsDistribution\DisposalRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;

final class DisposalController
{
    public function __invoke(DisposalRequest $request, ReadDisposalsAction $read, TransitionDisposalAction $action, DisposalService $service): JsonResponse
    {
        abort_unless($read->ready(), 503, 'Disposals require a database update.');
        $m = app('municipal_id');
        $user = $request->user()->id;
        $command = $request->route('command');
        if ($request->route('programId') && $request->route('programId') !== $request->validated('program_id')) {
            throw ValidationException::withMessages(['program_id' => 'Use the selected program for this disposal.']);
        }
        if ($command === 'batches') {
            $service->actor($m, $user, 'prepare');

            return response()->json($read->batches($m, $request->validated()));
        }
        try {
            $d = $action->execute(new DisposalCommandDto($m, $user, $request->route('disposalId'), $command, $request->safe()->except(['file'])), $request->file('file'));

            return response()->json(['id' => $d->id, 'version' => $d->version]);
        } catch (\DomainException $e) {
            throw ValidationException::withMessages(['disposal' => $e->getMessage()]);
        }
    }
}
