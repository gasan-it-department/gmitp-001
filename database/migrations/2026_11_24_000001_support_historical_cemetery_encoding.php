<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cemetery_decedents', function (Blueprint $table) {
            $table->date('date_of_registration')->nullable()->change();
        });
        Schema::table('cemetery_interments', function (Blueprint $table) {
            $table->text('historical_source')->nullable();
            $table->foreignUlid('historical_encoded_by')->nullable()->constrained('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        if (DB::table('cemetery_decedents')->whereNull('date_of_registration')->exists()
            || DB::table('cemetery_interments')->whereNotNull('historical_source')->exists()) {
            throw new RuntimeException('Cannot roll back while records rely on historical encoding.');
        }
        Schema::table('cemetery_interments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('historical_encoded_by');
            $table->dropColumn('historical_source');
        });
        Schema::table('cemetery_decedents', function (Blueprint $table) {
            $table->date('date_of_registration')->nullable(false)->change();
        });
    }
};
