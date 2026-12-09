<?php

use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    require __DIR__.'/api/v1/aga.php';
    require __DIR__.'/api/v1/auth.php';
    require __DIR__.'/api/v1/announcement.php';
    require __DIR__.'/api/v1/community_report.php';
    require __DIR__.'/api/v1/event.php';
    require __DIR__.'/api/v1/establishment.php';
    require __DIR__.'/api/v1/facility.php';
    require __DIR__.'/api/v1/support_ticket.php';
    require __DIR__.'/api/v1/tourism.php';
});
