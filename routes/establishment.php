<?php

use App\External\Api\Controllers\Establishment\EstablishmentController;
use App\External\Web\Controllers\Establishment\PublicEstablishmentController;
use Illuminate\Support\Facades\Route;

Route::prefix('api/establishments')
    ->middleware(['municipalityContext', 'auth', 'admin', 'permission:establishment.access'])
    ->controller(EstablishmentController::class)
    ->name('api.establishments.')
    ->group(function () {
        Route::get('/', 'index')->middleware('permission:establishment.view')->name('index');
        Route::get('/{id}', 'show')->whereUlid('id')->middleware('permission:establishment.view')->name('show');
        Route::post('/', 'save')->middleware('permission:establishment.manage')->name('store');
        Route::patch('/{id}', 'save')->whereUlid('id')->middleware('permission:establishment.manage')->name('update');
        Route::patch('/{id}/publish', 'publish')->whereUlid('id')->middleware('permission:establishment.publish')->name('publish');
        Route::delete('/{id}', 'destroy')->whereUlid('id')->middleware('permission:establishment.delete')->name('destroy');
    });

Route::inertia('{municipality}/admin/establishments', 'Establishment/Admin/Index')
    ->middleware(['municipalityContext', 'auth', 'admin', 'permission:establishment.access', 'permission:establishment.view'])
    ->name('establishment.admin.index');

Route::prefix('{municipality}/establishments')->middleware('municipalityContext')
    ->controller(PublicEstablishmentController::class)->name('establishment.public.')->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('/{id}', 'show')->whereUlid('id')->name('show');
    });