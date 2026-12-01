<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('Cemetery hierarchy enforcement requires PostgreSQL.');
        }

        // Cemetery setup is empty; no legacy-data checks or backfill are needed.
        DB::statement('ALTER TABLE cemetery_blocks ADD COLUMN cemetery_site_id char(26) NOT NULL');

        // Site is derived, never accepted as an independent choice on a block.
        DB::unprepared(<<<'SQL'
            CREATE FUNCTION cemetery_derive_block_site() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                SELECT cemetery_site_id INTO NEW.cemetery_site_id
                FROM cemetery_sections WHERE id = NEW.section_id;
                RETURN NEW;
            END;
            $$;
            CREATE TRIGGER cemetery_block_site_before_write
            BEFORE INSERT OR UPDATE ON cemetery_blocks
            FOR EACH ROW EXECUTE FUNCTION cemetery_derive_block_site();
            SQL);

        DB::statement('ALTER TABLE cemetery_sections ADD CONSTRAINT cem_sections_ownership_unique UNIQUE (id, municipal_id, cemetery_site_id)');
        DB::statement('ALTER TABLE cemetery_blocks ADD CONSTRAINT cem_blocks_ownership_unique UNIQUE (id, municipal_id, cemetery_site_id)');
        DB::statement('ALTER TABLE cemetery_plots ADD CONSTRAINT cem_plots_ownership_unique UNIQUE (id, municipal_id, cemetery_site_id, block_id)');
        DB::statement('ALTER TABLE cemetery_blocks ADD CONSTRAINT cem_blocks_section_ownership_fk FOREIGN KEY (section_id, municipal_id, cemetery_site_id) REFERENCES cemetery_sections (id, municipal_id, cemetery_site_id) ON DELETE RESTRICT');
        DB::statement('ALTER TABLE cemetery_plots ADD CONSTRAINT cem_plots_block_ownership_fk FOREIGN KEY (block_id, municipal_id, cemetery_site_id) REFERENCES cemetery_blocks (id, municipal_id, cemetery_site_id) ON DELETE RESTRICT');
        // NO ACTION preserves the existing single-column FK's SET NULL on parent deletion.
        DB::statement('ALTER TABLE cemetery_plots ADD CONSTRAINT cem_plots_parent_ownership_fk FOREIGN KEY (parent_plot_id, municipal_id, cemetery_site_id, block_id) REFERENCES cemetery_plots (id, municipal_id, cemetery_site_id, block_id) DEFERRABLE INITIALLY DEFERRED');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE cemetery_plots DROP CONSTRAINT cem_plots_parent_ownership_fk');
        DB::statement('ALTER TABLE cemetery_plots DROP CONSTRAINT cem_plots_block_ownership_fk');
        DB::statement('ALTER TABLE cemetery_blocks DROP CONSTRAINT cem_blocks_section_ownership_fk');
        DB::statement('ALTER TABLE cemetery_plots DROP CONSTRAINT cem_plots_ownership_unique');
        DB::statement('ALTER TABLE cemetery_blocks DROP CONSTRAINT cem_blocks_ownership_unique');
        DB::statement('ALTER TABLE cemetery_sections DROP CONSTRAINT cem_sections_ownership_unique');
        DB::statement('DROP TRIGGER cemetery_block_site_before_write ON cemetery_blocks');
        DB::statement('DROP FUNCTION cemetery_derive_block_site()');
        DB::statement('ALTER TABLE cemetery_blocks DROP COLUMN cemetery_site_id');
    }
};
