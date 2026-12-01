<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cemetery_map_walking_networks', function (Blueprint $table) {
            $table->ulid('cemetery_site_id')->primary();
            $table->ulid('municipal_id');
            $table->jsonb('markers');
            $table->jsonb('walkways');
            $table->unsignedInteger('version');
            $table->timestamps();
            $table->foreign(['cemetery_site_id', 'municipal_id'], 'cem_walk_net_site_fk')
                ->references(['id', 'municipal_id'])->on('cemetery_sites')->restrictOnDelete();
        });

        Schema::create('cemetery_map_walkway_access', function (Blueprint $table) {
            $table->ulid('plot_id')->primary();
            $table->ulid('municipal_id');
            $table->ulid('cemetery_site_id');
            $table->uuid('marker_id');
            $table->foreign(['plot_id', 'municipal_id', 'cemetery_site_id'], 'cem_walk_access_plot_fk')
                ->references(['id', 'municipal_id', 'cemetery_site_id'])->on('cemetery_plots')->cascadeOnDelete();
            $table->foreign('cemetery_site_id', 'cem_walk_access_network_fk')
                ->references('cemetery_site_id')->on('cemetery_map_walking_networks')->cascadeOnDelete();
            $table->index(['municipal_id', 'cemetery_site_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cemetery_map_walkway_access');
        Schema::dropIfExists('cemetery_map_walking_networks');
    }
};
