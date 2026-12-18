<?php

namespace App\External\Web\Controllers\GoodsDistribution;

use App\Core\GoodsDistribution\Actions\ReadDisposalsAction;
use App\Core\GoodsDistribution\Services\DisposalService;
use App\External\Api\Request\GoodsDistribution\DisposalRequest;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

final class ShowDisposalsController
{
    public function __invoke(DisposalRequest $request, ReadDisposalsAction $read, DisposalService $service): mixed
    {
        $m = app('municipal_id');
        $service->actor($m, $request->user()->id, 'view');
        $screen = $request->route('screen');
        if (! $read->ready()) {
            return Inertia::render('GoodsDistribution/Disposals', ['screen' => 'unavailable']);
        }
        $d = $request->route('disposalId') ? $service->record($m, $request->route('disposalId')) : null;
        if ($screen === 'attachment') {
            $file = $d->media()->where('collection_name', 'disposal_evidence')->whereKey($request->route('mediaId'))->firstOrFail();

            return Storage::disk($file->disk)->download($file->getPathRelativeToRoot(), $file->name.'.'.pathinfo($file->file_name, PATHINFO_EXTENSION), ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
        }
        if ($screen === 'edit') {
            abort_unless(in_array($d->status, ['draft', 'returned'], true), 403);
        }

        $options = $read->options($m);
        if ($screen === 'create' && $request->validated('program_id')) {
            abort_unless(in_array($request->validated('program_id'), array_column($options['programs'], 'id'), true), 404);
        }

        return Inertia::render('GoodsDistribution/Disposals', [
            'screen' => $screen, 'filters' => $request->validated(), 'options' => $options,
            'capabilities' => array_values(array_filter(['prepare', 'approve', 'dispose'], fn ($p) => $request->user()->can('goods_distribution.disposals.'.$p))),
            ...($d ? $read->details($d) : []),
            'listing' => $screen === 'list' ? $read->listing($m, $request->validated()) : null]);
    }
}
