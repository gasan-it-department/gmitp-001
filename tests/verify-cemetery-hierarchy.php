<?php

// PostgreSQL integration check: all fixtures and DDL live in a new schema and roll back.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

if (DB::getDriverName() !== 'pgsql') {
    throw new RuntimeException('Run this verification against PostgreSQL.');
}
$schema = 'cem_hierarchy_test_'.bin2hex(random_bytes(6));
$checks = 0;
$check = function (bool $result, string $message) use (&$checks): void {
    if (! $result) {
        throw new RuntimeException($message);
    }
    $checks++;
};
$reject = function (Closure $write) use ($check): void {
    DB::statement('SAVEPOINT invalid_write');
    try {
        $write();
        DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
    } catch (QueryException $exception) {
        DB::statement('ROLLBACK TO SAVEPOINT invalid_write');
        $check($exception->getCode() === '23503', 'Expected foreign key rejection: '.$exception->getMessage());
        DB::statement('RELEASE SAVEPOINT invalid_write');

        return;
    }
    throw new RuntimeException('Invalid hierarchy was accepted.');
};

DB::beginTransaction();
try {
    DB::statement('CREATE SCHEMA '.$schema);
    DB::statement('SET LOCAL search_path TO '.$schema);
    DB::statement('CREATE TABLE municipalities (id char(26) PRIMARY KEY)');
    foreach (['000002_create_cemetery_sites', '000003_create_cemetery_sections', '000004_create_cemetery_blocks', '000005_create_cemetery_plots'] as $name) {
        (require database_path('migrations/2026_06_14_'.$name.'_table.php'))->up();
    }
    $migration = require database_path('migrations/2026_11_17_000001_enforce_cemetery_hierarchy_ownership.php');
    $migration->up();
    $municipal = (string) Str::ulid();
    $otherMunicipal = (string) Str::ulid();
    DB::table('municipalities')->insert([['id' => $municipal], ['id' => $otherMunicipal]]);
    $sites = [];
    $sections = [];
    $blocks = [];
    foreach ([$municipal, $municipal, $otherMunicipal] as $i => $tenant) {
        $sites[$i] = (string) Str::ulid();
        $sections[$i] = (string) Str::ulid();
        $blocks[$i] = (string) Str::ulid();
        DB::table('cemetery_sites')->insert(['id' => $sites[$i], 'municipal_id' => $tenant, 'name' => 'SITE '.$i]);
        DB::table('cemetery_sections')->insert(['id' => $sections[$i], 'municipal_id' => $tenant, 'cemetery_site_id' => $sites[$i], 'name' => 'SECTION '.$i]);
        DB::table('cemetery_blocks')->insert(['id' => $blocks[$i], 'municipal_id' => $tenant, 'section_id' => $sections[$i], 'name' => 'BLOCK '.$i]);
    }
    $reject(fn () => DB::table('cemetery_blocks')->where('id', $blocks[0])->update(['municipal_id' => $otherMunicipal]));
    $newBlock = ['id' => (string) Str::ulid(), 'municipal_id' => $municipal, 'section_id' => $sections[0], 'name' => 'NEW'];
    DB::table('cemetery_blocks')->insert($newBlock);
    $check(DB::table('cemetery_blocks')->where('id', $newBlock['id'])->value('cemetery_site_id') === $sites[0], 'Site derivation failed.');
    $reject(fn () => DB::table('cemetery_blocks')->where('id', $blocks[0])->update(['section_id' => $sections[2]]));
    $plot = ['id' => (string) Str::ulid(), 'municipal_id' => $municipal, 'cemetery_site_id' => $sites[0], 'block_id' => $blocks[0], 'name' => 'PARENT', 'type' => 'apartment_niche', 'occupancy_mode' => 'slotted', 'capacity' => 1];
    DB::table('cemetery_plots')->insert($plot);
    $reject(fn () => DB::table('cemetery_plots')->where('id', $plot['id'])->update(['cemetery_site_id' => $sites[1]]));
    $reject(fn () => DB::table('cemetery_plots')->where('id', $plot['id'])->update(['block_id' => $blocks[2]]));
    $reject(fn () => DB::table('cemetery_blocks')->where('id', $blocks[0])->update(['section_id' => $sections[1]]));
    $reject(fn () => DB::table('cemetery_sections')->where('id', $sections[0])->update(['cemetery_site_id' => $sites[1]]));
    $child = array_replace($plot, ['id' => (string) Str::ulid(), 'name' => 'CHILD', 'parent_plot_id' => $plot['id'], 'occupancy_mode' => 'single']);
    DB::table('cemetery_plots')->insert($child);
    DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
    $reject(fn () => DB::table('cemetery_plots')->where('id', $child['id'])->update(['block_id' => $newBlock['id']]));
    DB::table('cemetery_plots')->where('id', $plot['id'])->delete();
    $check(DB::table('cemetery_plots')->where('id', $child['id'])->value('parent_plot_id') === null, 'Existing null-on-parent-delete behavior changed.');
    $migration->down();
    $check(DB::table('cemetery_plots')->count() === 1, 'Rollback removed records.');
    DB::table('cemetery_plots')->delete();
    DB::table('cemetery_blocks')->delete();
    $migration->up();
    $check(DB::table('cemetery_blocks')->count() === 0, 'Reapplying on empty setup failed.');
    echo "PASS: {$checks} PostgreSQL hierarchy checks. All fixtures rolled back.\n";
} catch (Throwable $error) {
    $failure = $error;
} finally {
    DB::rollBack();
}
if (isset($failure)) {
    fwrite(STDERR, $failure->getMessage().PHP_EOL);
    exit(1);
}
