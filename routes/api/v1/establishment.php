<?php

use App\External\Api\Controllers\V1\Establishment\PublicEstablishmentController;
use Illuminate\Support\Facades\Route;

Route::prefix('establishments')->middleware('municipalityContext')
    ->controller(PublicEstablishmentController::class)->name('api.v1.establishments.')
    ->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/{id}', 'show')->whereUlid('id')->name('show');
    });
