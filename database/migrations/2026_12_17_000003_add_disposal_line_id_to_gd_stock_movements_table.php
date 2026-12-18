<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gd_stock_movements', function (Blueprint $table): void {
            $table->ulid('disposal_line_id')->nullable()->unique();
            $table->foreign(['disposal_line_id', 'municipal_id', 'stock_receipt_line_id', 'base_unit'], 'gd_movement_disposal_fk')->references(['id', 'municipal_id', 'stock_receipt_line_id', 'base_unit'])->on('gd_disposal_lines')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('gd_stock_movements', function (Blueprint $table): void {
            $table->dropForeign('gd_movement_disposal_fk');
            $table->dropUnique(['disposal_line_id']);
            $table->dropColumn('disposal_line_id');
        });
    }
};
