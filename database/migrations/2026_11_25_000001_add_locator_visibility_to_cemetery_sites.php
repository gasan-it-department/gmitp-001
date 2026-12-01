<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cemetery_sites', fn (Blueprint $t) => $t->boolean('locator_visible')->default(false));
    }

    public function down(): void
    {
        Schema::table('cemetery_sites', fn (Blueprint $t) => $t->dropColumn('locator_visible'));
    }
};
