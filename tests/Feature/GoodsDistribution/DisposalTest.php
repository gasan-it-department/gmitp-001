<?php

use App\Core\GoodsDistribution\Actions\ReadDisposalsAction;
use App\Core\GoodsDistribution\Actions\TransitionDisposalAction;
use App\Core\GoodsDistribution\Dto\DisposalCommandDto;
use App\Core\GoodsDistribution\Models\Disposal;
use App\Core\GoodsDistribution\Models\StockMovement;
use App\Core\GoodsDistribution\Services\StockLedgerService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

require_once __DIR__.'/../../Support/BulkDispatchFixture.php';
require_once __DIR__.'/../../Support/GoodsConcurrency.php';

beforeEach(function () {
    if (! str_starts_with(DB::connection()->getDatabaseName(), 'codex_gd_test_')) {
        throw new LogicException('Disposable PostgreSQL required');
    }
    bulkFixture($this);
    foreach (glob(database_path('migrations/2026_12_17_*gd_*')) as $path) {
        (require $path)->up();
    }
    $this->caps = array_map(fn ($p) => 'goods_distribution.disposals.'.$p, ['view', 'prepare', 'approve', 'dispose']);
    $this->actor->givePermissionTo($this->caps);
    $this->batch = goodsReceipt($this, true)->lines()->first();
    $this->data = ['program_id' => $this->program->id, 'storage_location_id' => $this->location->id, 'lines' => [['stock_receipt_line_id' => $this->batch->id, 'quantity' => '20', 'reason' => 'damaged']]];
    $this->ledger = app(StockLedgerService::class);
});
afterEach(function () {
    if (! str_starts_with(DB::connection()->getDatabaseName(), 'codex_gd_test_')) {
        return;
    }
    foreach (array_reverse(glob(database_path('migrations/2026_12_17_*gd_*'))) as $path) {
        (require $path)->down();
    }
    goodsDistributionCleanup();
});
function disposalStep(object $t, string $op, ?Disposal $d = null, array $input = []): Disposal
{
    return app(TransitionDisposalAction::class)->execute(new DisposalCommandDto($t->municipalId, $t->actor->id, $d?->id, $op, ['operation_key' => (string) Str::uuid(), 'version' => $d?->version, ...($op === 'create' ? $t->data : []), ...$input]));
}
it('holds 20 of 250 through approval and posts exactly one deduction on physical disposal', function () {
    $key = (string) Str::uuid();
    $d = disposalStep($this, 'create', null, ['operation_key' => $key]);
    expect(disposalStep($this, 'create', null, ['operation_key' => $key])->id)->toBe($d->id);
    expect($this->ledger->reserved($this->batch))->toBe(0);
    $p = disposalStep($this, 'submit', $d);
    expect($this->ledger->reserved($this->batch))->toBe(20000);
    $a = disposalStep($this, 'approve', $p);
    expect($this->ledger->balance($this->batch))->toBe(250000);
    $read = app(ReadDisposalsAction::class);
    expect((float) $read->batches($this->municipalId, $this->data)['data'][0]->disposable)->toBe(230.0);
    $payload = ['operation_key' => (string) Str::uuid(), 'confirmed' => true, 'actual_disposal_on' => today()->toDateString(), 'disposal_method' => 'destruction', 'responsible_person' => 'Staff'];
    $done = disposalStep($this, 'dispose', $a, $payload);
    disposalStep($this, 'dispose', $a, $payload);
    expect($done->status)->toBe('disposed')->and($this->ledger->balance($this->batch))->toBe(230000)->and($this->ledger->reserved($this->batch))->toBe(0);
    expect(StockMovement::whereNotNull('disposal_line_id')->count())->toBe(1);
    expect(fn () => disposalStep($this, 'dispose', $a, [...$payload, 'responsible_person' => 'Other']))->toThrow(DomainException::class);
    expect(fn () => disposalStep($this, 'cancel', $done, ['safe' => true, 'reason' => 'late']))->toThrow(DomainException::class);
    expect($read->listing($this->municipalId, ['status' => 'disposed'])['total'])->toBe(1);
});
it('keeps returned holds and requires confirmation before reducing or cancelling', function () {
    $p = disposalStep($this, 'submit', disposalStep($this, 'create'));
    $r = disposalStep($this, 'return', $p, ['reason' => 'check count']);
    $this->data['lines'][0]['quantity'] = '10.123';
    expect(fn () => disposalStep($this, 'update', $r, $this->data))->toThrow(DomainException::class);
    expect($this->ledger->reserved($this->batch))->toBe(20000);
    $r = disposalStep($this, 'update', $r, [...$this->data, 'safe' => true]);
    expect($this->ledger->reserved($this->batch))->toBe(10123);
    expect(fn () => disposalStep($this, 'cancel', $r, ['reason' => 'error']))->toThrow(DomainException::class);
    disposalStep($this, 'cancel', $r, ['reason' => 'error', 'safe' => true]);
    expect($this->ledger->reserved($this->batch))->toBe(0);
});
it('rejects stale reviews, conflicting reservations and unauthorized approvals', function () {
    $d = disposalStep($this, 'create');
    $p = disposalStep($this, 'submit', $d);
    expect(fn () => disposalStep($this, 'approve', $d))->toThrow(DomainException::class);
    $this->data['lines'][0]['quantity'] = '231';
    $other = disposalStep($this, 'create');
    expect(fn () => disposalStep($this, 'submit', $other))->toThrow(DomainException::class);
    $this->actor->revokePermissionTo('goods_distribution.disposals.approve');
    expect(fn () => disposalStep($this, 'approve', $p))->toThrow(Illuminate\Auth\Access\AuthorizationException::class);
    expect(fn () => app(ReadDisposalsAction::class)->details(app(App\Core\GoodsDistribution\Services\DisposalService::class)->record($this->otherMunicipalId, $d->id)))->toThrow(Illuminate\Database\Eloquent\ModelNotFoundException::class);
});
it('rejects changed program context and incomplete or duplicate batch submissions', function () {
    goodsInventoryHttp($this, $this->caps);
    $this->postJson('/api/goods-distribution/disposals/programs/'.Str::ulid(), [...$this->data, 'operation_key' => (string) Str::uuid()])->assertUnprocessable();
    $draft = disposalStep($this, 'create', null, ['lines' => []]);
    expect(fn () => disposalStep($this, 'submit', $draft))->toThrow(DomainException::class);
    $this->data['lines'][] = $this->data['lines'][0];
    expect(fn () => disposalStep($this, 'create'))->toThrow(DomainException::class);
    expect(Disposal::count())->toBe(1);
});

it('accepts evidence through the scoped API and protects downloads', function () {
    Storage::fake('local');
    goodsInventoryHttp($this, $this->caps);
    $url = '/api/goods-distribution/disposals';
    $id = $this->postJson($url, ['operation_key' => (string) Str::uuid(), ...$this->data])->assertOk()->json('id');
    $this->postJson("$url/$id/attachments", ['version' => 1, 'operation_key' => (string) Str::uuid(), 'file' => UploadedFile::fake()->createWithContent('record.pdf', "%PDF-1.4\n%%EOF")])->assertOk();
    $d = Disposal::findOrFail($id);
    $info = app(ReadDisposalsAction::class)->details($d);
    $media = $info['attachments'][0]['id'];
    $path = "/inventory-test/goods-distribution/disposals/$id/attachments/$media";
    $this->get($path)->assertOk();
    $this->actor->revokePermissionTo('goods_distribution.disposals.view');
    $this->get($path)->assertForbidden();
});
it('serializes submissions against individual, bulk, adjustment and other disposal commands', function (string $competitor) {
    $this->data['lines'][0]['quantity'] = '250';
    $d = disposalStep($this, 'create');
    $cmd = ['command' => 'disposal', 'transition' => 'submit', 'id' => $d->id, 'data' => ['version' => 1, 'operation_key' => (string) Str::uuid()]];
    $other = ['command' => $competitor, 'transition' => 'approve', 'data' => ['version' => 1, 'operation_key' => (string) Str::uuid()]];
    if ($competitor === 'distribution') {
        $r = goodsTransition($this, goodsRequest($this), 'review');
        $other['request_id'] = $r->id;
        $other['data']['version'] = $r->version;
        $other['data']['recipient_reviewed'] = true;
    } elseif ($competitor === 'bulk-transition') {
        $b = bulkDraft($this);
        $other['dispatch_id'] = $b->id;
        $other['data']['version'] = $b->version;
        $other['data']['fingerprint'] = app(App\Core\GoodsDistribution\Services\BulkDispatchAllocationService::class)->approvalPreview($b)['fingerprint'];
    } elseif ($competitor === 'adjust') {
        $other += ['key' => (string) Str::uuid(), 'line_id' => $this->batch->id, 'quantity' => '1'];
    } else {
        $other['transition'] = 'submit';
        $other['id'] = disposalStep($this, 'create')->id;
    }
    $results = competingGoodsCommands($this, [$cmd, $other]);
    expect(array_sum(array_column($results, 'ok')))->toBe(1);
    expect($this->ledger->reserved($this->batch))->toBeLessThanOrEqual($this->ledger->balance($this->batch));
})->with(['distribution', 'bulk-transition', 'adjust', 'disposal']);

it('allows expired inactive goods but prevents a receipt void during reservation', function () {
    $batch = goodsReceipt($this, true, ['received_on' => today()->subDays(3)->toDateString(), 'lines' => [['program_id' => $this->program->id, 'item_id' => $this->item->id, 'quantity' => '15', 'expires_on' => today()->subDay()->toDateString()]]])->lines()->first();
    $this->item->update(['is_active' => false]);
    $this->data['lines'][] = ['stock_receipt_line_id' => $batch->id, 'quantity' => '10', 'reason' => 'expired'];
    $p = disposalStep($this, 'submit', disposalStep($this, 'create'));
    expect($this->ledger->reserved($batch))->toBe(10000);
    expect(fn () => app(App\Core\GoodsDistribution\Actions\VoidStockReceiptAction::class)->execute($this->municipalId, $batch->stock_receipt_id, $this->actor->id, 'Test invalid void', true, true))->toThrow(DomainException::class);
});

it('enforces whole pieces and the other reason explanation', function () {
    $item = App\Core\GoodsDistribution\Models\Item::create(['municipal_id' => $this->municipalId, 'name' => 'Cans', 'code' => 'CANS', 'base_unit' => 'piece', 'is_active' => true]);
    $batch = goodsReceipt($this, true, ['lines' => [['program_id' => $this->program->id, 'item_id' => $item->id, 'quantity' => '12']]])->lines()->first();
    $this->data['lines'] = [['stock_receipt_line_id' => $batch->id, 'quantity' => '1.5', 'reason' => 'other']];
    expect(fn () => disposalStep($this, 'create'))->toThrow(DomainException::class);
    $this->data['lines'][0]['quantity'] = '2';
    $d = disposalStep($this, 'create');
    expect(fn () => disposalStep($this, 'submit', $d))->toThrow(DomainException::class);
    $this->data['lines'][0]['reason_details'] = 'Packaging defect';
    $d = disposalStep($this, 'update', $d, $this->data);
    disposalStep($this, 'submit', $d);
    expect($this->ledger->reserved($batch))->toBe(2000);
});

it('records one deduction for simultaneous finalization retries and permits append-only evidence', function () {
    $a = disposalStep($this, 'approve', disposalStep($this, 'submit', disposalStep($this, 'create')));
    $cmd = ['command' => 'disposal', 'id' => $a->id, 'transition' => 'dispose', 'data' => ['operation_key' => (string) Str::uuid(), 'version' => $a->version, 'confirmed' => true, 'actual_disposal_on' => today()->toDateString(), 'disposal_method' => 'destruction', 'responsible_person' => 'Staff']];
    expect(array_column(competingGoodsCommands($this, [$cmd, $cmd]), 'ok'))->toBe([true, true]);
    expect(StockMovement::where('type', 'disposal')->count())->toBe(1);
    Storage::fake('local');
    goodsInventoryHttp($this, $this->caps);
    $a->refresh();
    $this->postJson("/api/goods-distribution/disposals/{$a->id}/attachments", ['operation_key' => (string) Str::uuid(), 'version' => $a->version, 'file' => UploadedFile::fake()->createWithContent('record.pdf', "%PDF-1.4\n%%EOF")])->assertOk();
    expect($a->fresh()->status)->toBe('disposed')->and($this->ledger->balance($this->batch))->toBe(230000);
});
