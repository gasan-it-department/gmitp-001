<?php

use Illuminate\Support\Facades\DB;

require_once __DIR__.'/../../Support/BulkDispatchFixture.php';
it('uses undated deliveries without rewriting movements on confirmation', function () {
    if (! str_starts_with(DB::connection()->getDatabaseName(), 'codex_gd_test_')) {
        $this->markTestSkipped('Disposable database required');
    }
    bulkFixture($this);
    try {
        (require database_path('migrations/2026_12_18_000001_allow_pending_gd_receipt_dates.php'))->up();
        $r = goodsReceipt($this, true, ['received_on' => null]);
        expect($r->received_on)->toBeNull();
        $a = goodsApproval($this, goodsRequest($this));
        goodsTransition($this, $a, 'release', goodsReleaseData($a));
        bulkDepart($this);
        $before = DB::table('gd_stock_movements')->orderBy('id')->get();
        goodsInventoryHttp($this, ['goods_distribution.inventory.manage']);
        $url = "/api/goods-distribution/stock-receipts/$r->id/received-date";
        $data = ['previous_date' => null, 'received_on' => today()->toDateString()];
        $this->patchJson($url, $data)->assertOk();
        expect($r->refresh()->received_on->toDateString())->toBe($data['received_on']);
        $this->patchJson($url, $data)->assertForbidden();
        $this->actor->givePermissionTo('goods_distribution.inventory.adjust');
        $this->patchJson($url, $data)->assertUnprocessable();
        $change = ['previous_date' => $data['received_on'], 'received_on' => today()->subDay()->toDateString()];
        $this->patchJson($url, $change)->assertUnprocessable();
        $this->patchJson($url, $change + ['reason' => 'Confirmed by delivery record'])->assertOk();
        $this->postJson('/api/goods-distribution/stock-receipts', goodsReceiptData($this, ['kind' => 'opening', 'received_on' => null]))->assertJsonValidationErrors('received_on');
        expect(DB::table('gd_stock_movements')->orderBy('id')->get())->toEqual($before);
    } finally {
        goodsDistributionCleanup();
    }
});
