<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cemetery_plots', fn (Blueprint $t) => $t->unique(['id', 'municipal_id', 'cemetery_site_id'], 'cem_plots_map_owner_unique'));
        Schema::create('cemetery_map_locations', function (Blueprint $t) {
            $t->ulid('id')->primary();
            $t->ulid('municipal_id');
            $t->ulid('cemetery_site_id');
            $t->string('kind', 16);
            $t->ulid('section_id')->nullable();
            $t->ulid('block_id')->nullable();
            $t->ulid('plot_id')->nullable();
            $t->jsonb('points');
            $t->string('crs')->default('EPSG:4326');
            $t->unsignedInteger('version')->default(1);
            $t->text('reason');
            $t->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignUlid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
            $t->foreign(['cemetery_site_id', 'municipal_id'], 'cem_map_site_fk')->references(['id', 'municipal_id'])->on('cemetery_sites')->restrictOnDelete();
            foreach (['section' => 'sections', 'block' => 'blocks', 'plot' => 'plots'] as $kind => $table) {
                $t->foreign([$kind.'_id', 'municipal_id', 'cemetery_site_id'], 'cem_map_'.$kind.'_fk')->references(['id', 'municipal_id', 'cemetery_site_id'])->on('cemetery_'.$table)->cascadeOnDelete();
                $t->unique($kind.'_id', 'cem_map_'.$kind.'_unique');
            }
            $t->index(['municipal_id', 'cemetery_site_id']);
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE cemetery_map_locations ADD CONSTRAINT cem_map_target_check CHECK (
                (kind = 'site' AND section_id IS NULL AND block_id IS NULL AND plot_id IS NULL) OR
                (kind = 'section' AND section_id IS NOT NULL AND block_id IS NULL AND plot_id IS NULL) OR
                (kind = 'block' AND block_id IS NOT NULL AND section_id IS NULL AND plot_id IS NULL) OR
                (kind = 'plot' AND plot_id IS NOT NULL AND section_id IS NULL AND block_id IS NULL))");
            DB::statement("ALTER TABLE cemetery_map_locations ADD CONSTRAINT cem_map_crs_check CHECK (crs = 'EPSG:4326')");
        }
        DB::statement("CREATE UNIQUE INDEX cem_map_site_boundary_unique ON cemetery_map_locations(cemetery_site_id) WHERE kind = 'site'");
        Schema::create('cemetery_map_backgrounds', function (Blueprint $t) {
            $t->ulid('id')->primary();
            $t->ulid('municipal_id');
            $t->ulid('cemetery_site_id');
            $t->string('name', 150);
            $t->string('category', 16);
            $t->string('format', 16);
            $t->jsonb('bounds')->nullable();
            $t->jsonb('features')->nullable();
            $t->text('attribution');
            $t->boolean('local_only')->default(true);
            $t->boolean('active')->default(false);
            $t->unsignedInteger('version')->default(1);
            $t->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
            $t->foreign(['cemetery_site_id', 'municipal_id'], 'cem_background_site_fk')->references(['id', 'municipal_id'])->on('cemetery_sites')->restrictOnDelete();
            $t->index(['municipal_id', 'cemetery_site_id']);
        });
        DB::statement('CREATE UNIQUE INDEX cem_background_active_unique ON cemetery_map_backgrounds(cemetery_site_id, category) WHERE active = true');
    }

    public function down(): void
    {
        Schema::dropIfExists('cemetery_map_backgrounds');
        Schema::dropIfExists('cemetery_map_locations');
        Schema::table('cemetery_plots', fn (Blueprint $t) => $t->dropUnique('cem_plots_map_owner_unique'));
    }
};
