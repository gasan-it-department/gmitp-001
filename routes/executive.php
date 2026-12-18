<?php

use App\External\Web\Controllers\ExecutiveDashboard\ShowGoodsDistributionDashboardController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'municipalityContext', 'admin', 'permission:executive.access', 'permission:executive.goods_distribution.view'])
    ->prefix('{municipality}/executive/goods-distribution')->name('executive.')->group(function () {
        Route::get('/', ShowGoodsDistributionDashboardController::class)->name('goods');
        Route::get('/report/{format}', ShowGoodsDistributionDashboardController::class)->whereIn('format', ['pdf', 'xlsx'])->name('report');
    });
