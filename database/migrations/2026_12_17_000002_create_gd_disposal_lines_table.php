<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gd_disposal_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->ulid('municipal_id');
            $table->foreign('municipal_id')->references('id')->on('municipalities')->restrictOnDelete();
            $table->ulid('disposal_id');
            $table->ulid('item_id');
            $table->ulid('stock_receipt_line_id');
            $table->unsignedInteger('line_number');
            $table->string('item_name_snapshot');
            $table->string('item_code_snapshot')->nullable();
            $table->string('receipt_reference_snapshot');
            $table->string('batch_reference_snapshot')->nullable();
            $table->string('source_name_snapshot');
            $table->date('expires_on')->nullable();
            $table->string('base_unit', 20);
            $table->decimal('quantity', 15, 3)->nullable();
            $table->string('reason')->nullable();
            $table->text('reason_details')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreign(['disposal_id', 'municipal_id'], 'gd_dl_parent_fk')->references(['id', 'municipal_id'])->on('gd_disposals')->restrictOnDelete();
            $table->foreign(['item_id', 'municipal_id', 'base_unit'], 'gd_dl_item_fk')->references(['id', 'municipal_id', 'base_unit'])->on('gd_items')->restrictOnDelete();
            $table->foreign(['stock_receipt_line_id', 'municipal_id', 'base_unit'], 'gd_dl_batch_fk')->references(['id', 'municipal_id', 'base_unit'])->on('gd_stock_receipt_lines')->restrictOnDelete();
            $table->unique(['id', 'municipal_id', 'stock_receipt_line_id', 'base_unit'], 'gd_dl_movement_unique');
            $table->index(['municipal_id', 'stock_receipt_line_id', 'is_active'], 'gd_dl_batch_idx');
            $table->timestamps();
        });
        DB::statement('CREATE UNIQUE INDEX gd_disposal_active_batches ON gd_disposal_lines (disposal_id, stock_receipt_line_id) WHERE is_active');
    }

    public function down(): void
    {
        Schema::dropIfExists('gd_disposal_lines');
    }
};
