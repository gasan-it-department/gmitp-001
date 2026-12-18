<?php

use App\Core\ExecutiveDashboard\Actions\GetGoodsDistributionDashboardAction;
use App\Core\ExecutiveDashboard\Dto\ExecutiveDashboardFiltersDto;
use Illuminate\Support\Facades\DB;

require_once __DIR__.'/../../Support/BulkDispatchFixture.php';

beforeEach(function () {
    if (! str_starts_with(DB::connection()->getDatabaseName(), 'codex_gd_test_')) {
        $this->markTestSkipped('Requires isolated PostgreSQL');
    }
    bulkFixture($this);
    goodsReceipt($this, true);
});
afterEach(function () {
    if (str_starts_with(DB::connection()->getDatabaseName(), 'codex_gd_test_')) {
        goodsDistributionCleanup();
    }
});
function executiveSummary(object $t, array $filters = []): array
{
    return app(GetGoodsDistributionDashboardAction::class)->execute(new ExecutiveDashboardFiltersDto($t->municipalId, $filters));
}
it('separates actual handovers and net reports from warehouse issues and hides names', function () {
    $a = goodsApproval($this, goodsRequest($this));
    goodsTransition($this, $a, 'release', goodsReleaseData($a));
    $dispatch = bulkDepart($this);
    bulkReconcile($this, $dispatch, 'distribution', [['item_id' => $this->item->id, 'quantity' => '80']]);
    $r = executiveSummary($this);
    expect($r['distribution'])->toMatchArray(['people' => 1, 'releases' => 1, 'bulk' => 1, 'entries' => 0, 'missing' => 1, 'outstanding' => 1]);
    expect(json_encode($r))->not->toContain('Susan')->not->toContain($this->filer->id);
    expect((float) $r['inventory']['stock'][0]['balance'])->toBe(148.0);
    expect((float) $r['inventory']['stock'][0]['with_staff'])->toBe(20.0);
    expect(array_sum(array_column($r['distribution']['rows'], 'total')))->toEqual(82);
    expect(executiveSummary($this, ['barangay' => 'UNO'])['distribution']['bulk'])->toBe(0);
    $past = executiveSummary($this, ['from' => '2000-01-01', 'to' => '2000-12-31']);
    expect($past['distribution']['rows'])->toBeEmpty()->and($past['inventory']['stock'])->toEqual($r['inventory']['stock']);
});
it('protects pages and downloads independently of administrative goods permissions', function () {
    goodsInventoryHttp($this, []);
    $url = '/inventory-test/executive/goods-distribution';
    $this->get($url)->assertForbidden();
    $this->actor->syncPermissions(['executive.access']);
    $this->get($url.'/report/pdf')->assertForbidden();
    $this->actor->syncPermissions(['executive.access', 'executive.goods_distribution.view']);
    $this->get($url, ['X-Inertia' => 'true'])->assertOk()->assertJsonPath('component', 'Executive/GoodsDistribution/Index');
    $this->get($url.'?program_id='.Illuminate\Support\Str::ulid())->assertNotFound();
    $pdf = $this->get($url.'/report/pdf')->assertOk();
    expect($pdf->getContent())->toStartWith('%PDF');
    $excel = $this->get($url.'/report/xlsx')->assertOk();
    expect($excel->streamedContent())->toStartWith('PK');
});
it('removes reversed reports and keeps the physical deduction', function () {
    $b = bulkDepart($this, null, ['destination_barangays' => ['Dili']]);
    $b = bulkReconcile($this, $b, 'distribution', [['item_id' => $this->item->id, 'quantity' => '50.125']]);
    expect(executiveSummary($this, ['barangay' => 'DILI'])['distribution']['rows'][0]['total'])->toBe('50.125');
    $data = ['version' => $b->version, 'operation_key' => (string) Illuminate\Support\Str::uuid(), 'reconciliation_id' => $b->reconciliations()->first()->id, 'reason' => 'Incorrect quantity'];
    app(App\Core\GoodsDistribution\Actions\ReconcileBulkDispatchAction::class)->execute(new App\Core\GoodsDistribution\Dto\BulkDispatchDto($this->municipalId, $this->actor->id, $data, $b->id), true);
    $r = executiveSummary($this);
    expect($r['distribution']['rows'])->toBeEmpty()->and((float) $r['inventory']['stock'][0]['balance'])->toBe(150.0);
});
