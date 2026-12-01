<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cemetery_map_backgrounds', fn (Blueprint $t) => $t->boolean('public_locator')->default(false));
        DB::statement('CREATE UNIQUE INDEX cem_locator_image_category ON cemetery_map_backgrounds(cemetery_site_id, category) WHERE public_locator = true');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX cem_locator_image_category');
        Schema::table('cemetery_map_backgrounds', fn (Blueprint $t) => $t->dropColumn('public_locator'));
    }
};
