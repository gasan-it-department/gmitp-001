<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gd_stock_receipts', function (Blueprint $table) {
            $table->date('received_on')->nullable()->change();
        });
    }

    public function down(): void
    {
        if (DB::table('gd_stock_receipts')->whereNull('received_on')->exists()) {
            throw new LogicException('Resolve pending receipt dates before rolling back.');
        }
        Schema::table('gd_stock_receipts', function (Blueprint $table) {
            $table->date('received_on')->nullable(false)->change();
        });
    }
};
