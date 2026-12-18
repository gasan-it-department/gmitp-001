<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gd_disposals', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->ulid('municipal_id');
            $table->foreign('municipal_id')->references('id')->on('municipalities')->restrictOnDelete();
            $table->ulid('program_id');
            $table->ulid('storage_location_id');
            $table->foreign(['program_id', 'municipal_id'], 'gd_disposal_program_fk')->references(['id', 'municipal_id'])->on('gd_programs')->restrictOnDelete();
            $table->foreign(['storage_location_id', 'municipal_id'], 'gd_disposal_storage_fk')->references(['id', 'municipal_id'])->on('gd_storage_locations')->restrictOnDelete();
            $table->string('reference', 60);
            $table->string('status', 32);
            $table->string('program_name_snapshot');
            $table->string('storage_name_snapshot');
            $table->string('external_reference')->nullable();
            $table->text('remarks')->nullable();
            $table->string('disposal_method')->nullable();
            $table->text('disposal_method_details')->nullable();
            $table->string('responsible_person')->nullable();
            $table->date('actual_disposal_on')->nullable();
            $table->text('disposal_notes')->nullable();
            $table->text('return_reason')->nullable();
            $table->text('cancel_reason')->nullable();
            $table->ulid('created_by_user_id')->nullable();
            $table->foreign('created_by_user_id')->references('id')->on('users')->nullOnDelete();

            $table->ulid('submitted_by_user_id')->nullable();
            $table->foreign('submitted_by_user_id')->references('id')->on('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->ulid('approved_by_user_id')->nullable();
            $table->foreign('approved_by_user_id')->references('id')->on('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->ulid('returned_by_user_id')->nullable();
            $table->foreign('returned_by_user_id')->references('id')->on('users')->nullOnDelete();
            $table->timestamp('returned_at')->nullable();
            $table->ulid('cancelled_by_user_id')->nullable();
            $table->foreign('cancelled_by_user_id')->references('id')->on('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->ulid('disposed_by_user_id')->nullable();
            $table->foreign('disposed_by_user_id')->references('id')->on('users')->nullOnDelete();
            $table->timestamp('disposed_at')->nullable();
            $table->uuid('submission_key');
            $table->char('submission_hash', 64);
            $table->json('operation_history');
            $table->unsignedInteger('version');
            $table->unique(['id', 'municipal_id']);
            $table->unique(['municipal_id', 'reference']);
            $table->unique(['municipal_id', 'submission_key']);
            $table->index(['municipal_id', 'status', 'created_at']);
            $table->index(['municipal_id', 'program_id', 'storage_location_id'], 'gd_disposal_program_idx');
            $table->timestamps();
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('gd_disposals');
    }
};
