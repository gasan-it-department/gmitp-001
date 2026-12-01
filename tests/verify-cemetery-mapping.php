<?php

// Isolated PostgreSQL schema: no application records or migration ledger are changed.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Core\Cemetery\Actions\Maps\GetWalkingNetworkAction;
use App\Core\Cemetery\Actions\Maps\SaveMapLocationAction;
use App\Core\Cemetery\Actions\Maps\SaveWalkingNetworkAction;
use App\Core\Cemetery\Actions\Maps\StoreMapBackgroundAction;
use App\Core\Cemetery\Dto\Maps\MapBackgroundDto;
use App\Core\Cemetery\Dto\Maps\MapLocationDto;
use App\Core\Cemetery\Support\MapGeometry;
use App\Core\Users\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

if (DB::getDriverName() !== 'pgsql') {
    throw new RuntimeException('PostgreSQL required.');
}
$checks = 0;
$check = function ($condition, $message) use (&$checks) {
    if (! $condition) {
        throw new RuntimeException($message);
    } $checks++;
};
$reject = function (Closure $callback, string $class) use ($check) {
    DB::statement('SAVEPOINT rejected_write');
    try {
        $callback();
    } catch (Throwable $e) {
        DB::statement('ROLLBACK TO SAVEPOINT rejected_write');
        $check($e instanceof $class, 'Unexpected exception: '.$e->getMessage());
        DB::statement('RELEASE SAVEPOINT rejected_write');

        return;
    }
    throw new RuntimeException('Invalid operation was accepted.');
};
DB::beginTransaction();
try {
    DB::statement('CREATE SCHEMA cem_map_test_'.($suffix = bin2hex(random_bytes(6))));
    DB::statement('SET LOCAL search_path TO cem_map_test_'.$suffix);
    DB::statement('CREATE TABLE municipalities (id char(26) PRIMARY KEY)');
    DB::statement('CREATE TABLE users (id char(26) PRIMARY KEY, municipal_id char(26))');
    foreach (['000002_create_cemetery_sites', '000003_create_cemetery_sections', '000004_create_cemetery_blocks', '000005_create_cemetery_plots'] as $name) {
        (require database_path('migrations/2026_06_14_'.$name.'_table.php'))->up();
    }
    (require database_path('migrations/2026_11_17_000001_enforce_cemetery_hierarchy_ownership.php'))->up();
    $migration = require database_path('migrations/2026_11_17_000002_create_cemetery_mapping_tables.php');
    $migration->up();
    $walkingMigration = require database_path('migrations/2026_11_20_000001_create_cemetery_walking_network_tables.php');
    $walkingMigration->up();
    (require database_path('migrations/0001_01_01_000003_create_activity_log_table.php'))->up();
    (require database_path('migrations/2026_04_20_170122_create_media_table.php'))->up();
    \Illuminate\Support\Facades\Storage::fake('local');
    $tenant = (string) Str::ulid();
    $other = (string) Str::ulid();
    $site = (string) Str::ulid();
    $section = (string) Str::ulid();
    DB::table('municipalities')->insert([['id' => $tenant], ['id' => $other]]);
    DB::table('cemetery_sites')->insert(['id' => $site, 'municipal_id' => $tenant, 'name' => 'TEST']);
    DB::table('cemetery_sections')->insert(['id' => $section, 'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'name' => 'A']);
    $actor = Mockery::mock(User::class)->makePartial();
    $actor->fill(['id' => (string) Str::ulid(), 'municipal_id' => $tenant]);
    $actor->shouldReceive('can')->with('cemetery.maps.manage')->andReturn(true);
    $actor->shouldReceive('getMorphClass')->andReturn('user');
    DB::table('users')->insert($actor->getAttributes());
    Gate::before(fn () => true);
    $action = new SaveMapLocationAction;
    $dto = new MapLocationDto('section', $section, [[121.85, 13.318]], 0, 'Initial pin');
    $row = $action->execute($tenant, $site, $actor, $dto);
    $check($row->version === 1 && count($row->points) === 1, 'Pin did not persist.');
    $check(DB::table('activity_log')->where('event', 'location_saved')->count() === 1, 'Audit missing.');
    $reject(fn () => $action->execute($tenant, $site, $actor, $dto), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $reject(fn () => $action->execute($other, $site, $actor, $dto), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $reject(fn () => $action->execute($tenant, $site, $actor, new MapLocationDto('section', (string) Str::ulid(), [[121, 13]], 0, 'Wrong target')), Illuminate\Database\Eloquent\ModelNotFoundException::class);
    $row = $action->execute($tenant, $site, $actor, new MapLocationDto('section', $section, [], 1, 'Unlink'), true);
    $check($row->points === [] && $row->version === 2, 'Unlink lost version history.');
    $reject(fn () => DB::table('cemetery_map_locations')->where('id', $row->id)->update(['municipal_id' => $other]), Illuminate\Database\QueryException::class);
    $reject(fn () => DB::table('cemetery_map_locations')->where('id', $row->id)->update(['kind' => 'plot']), Illuminate\Database\QueryException::class);
    MapGeometry::validate([[121, 13], [122, 13], [122, 14], [121, 14]]);
    $check(true, 'Polygon valid.');
    foreach ([[[121, 13], [122, 14], [121, 14], [122, 13]], [[181, 13]], [[121, 13], [122, 14]]] as $points) {
        $reject(fn () => MapGeometry::validate($points), Illuminate\Validation\ValidationException::class);
    }
    $backgrounds = new StoreMapBackgroundAction;
    $attrs = ['name' => 'Draft', 'category' => 'clean', 'format' => 'geojson', 'features' => ['type' => 'FeatureCollection', 'features' => []], 'attribution' => 'Test', 'local_only' => false];
    $b = $backgrounds->execute($tenant, $site, $actor, new MapBackgroundDto($attrs, null));
    $check(! $b->active, 'Upload must remain draft.');
    $backgrounds->activate($tenant, $site, $b->id, $actor, 1, true, 'Approved');
    $check($b->refresh()->active && $b->version === 2, 'Activation failed.');
    $reject(fn () => $backgrounds->activate($tenant, $site, $b->id, $actor, 1, false, 'Stale'), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $b2 = $backgrounds->execute($tenant, $site, $actor, new MapBackgroundDto($attrs, null));
    $backgrounds->activate($tenant, $site, $b2->id, $actor, 1, true, 'Replace');
    $check(! $b->refresh()->active && $b->version === 3, 'Replacement did not deactivate previous revision.');
    $image = \Illuminate\Http\UploadedFile::fake()->image('reference.png', 20, 20);
    $imageBackground = $backgrounds->execute($tenant, $site, $actor, new MapBackgroundDto([...$attrs, 'format' => 'image', 'features' => null, 'bounds' => [121, 13, 122, 14]], $image));
    $media = $imageBackground->getFirstMedia('map_reference');
    $check($media && $media->disk === 'local' && is_file($media->getPath()), 'Private reference upload failed.');
    $check(str_contains($media->getPath(), $tenant) && str_contains($media->getPath(), $site), 'Private media path is not tenant/site scoped.');
    $path = $media->getPath();
    $reject(fn () => $backgrounds->delete($tenant, $site, $imageBackground->id, $actor, 2, 'Stale'), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $backgrounds->activate($tenant, $site, $imageBackground->id, $actor, 1, true, 'Preview approved');
    $reject(fn () => $backgrounds->delete($tenant, $site, $imageBackground->id, $actor, 2, 'Active'), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $check(is_file($path), 'Active image must survive rejected deletion.');
    $backgrounds->activate($tenant, $site, $imageBackground->id, $actor, 2, false, 'Retire');
    $backgrounds->delete($tenant, $site, $imageBackground->id, $actor, 3, 'Wrong image');
    $check(! is_file($path) && ! $imageBackground->fresh() && ! $media->fresh(), 'Reference file and records must be deleted.');
    $audit = DB::table('activity_log')->where('event', 'background_deleted')->where('subject_id', $imageBackground->id)->first();
    $check($audit && $audit->causer_id === $actor->id && json_decode($audit->properties, true)['file_name'] === 'reference.png', 'Deletion audit missing.');
    $backgrounds->activate($tenant, $site, $b2->id, $actor, $b2->refresh()->version, true, 'Restore reference');
    $reject(fn () => $backgrounds->delete($tenant, $site, $b2->id, $actor, $b2->refresh()->version, 'Active guide'), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $backgrounds->delete($tenant, $site, $b->id, $actor, $b->version, 'Outdated boundary');
    $check(! $b->fresh() && $b2->refresh()->active, 'Only the selected inactive guide should be removed.');
    $entry = DB::table('activity_log')->where('event', 'background_deleted')->where('subject_id', $b->id)->first();
    $check($entry && json_decode($entry->properties, true)['reason'] === 'Outdated boundary', 'GeoJSON deletion reason must be recorded.');
    DB::statement('CREATE TABLE cemetery_interments (id char(26) PRIMARY KEY, municipal_id char(26), plot_id char(26), ended_at timestamp, voided_at timestamp, deleted_at timestamp)');
    $block = (string) Str::ulid();
    $plot = (string) Str::ulid();
    $child = (string) Str::ulid();
    $regular = (string) Str::ulid();
    DB::table('cemetery_blocks')->insert(['id' => $block, 'municipal_id' => $tenant, 'section_id' => $section, 'name' => 'B']);
    $plotData = ['id' => $plot, 'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'block_id' => $block, 'name' => 'Apartment', 'type' => 'apartment_niche', 'occupancy_mode' => 'slotted', 'capacity' => 1];
    DB::table('cemetery_plots')->insert($plotData);
    DB::table('cemetery_plots')->insert([...$plotData, 'id' => $child, 'parent_plot_id' => $plot, 'name' => 'Niche', 'occupancy_mode' => 'single']);
    DB::table('cemetery_plots')->insert([...$plotData, 'id' => $regular, 'name' => 'Plot 1', 'type' => 'lawn_lot', 'occupancy_mode' => 'single']);
    $secondSection = (string) Str::ulid();
    $secondBlock = (string) Str::ulid();
    $secondPlot = (string) Str::ulid();
    DB::table('cemetery_sections')->insert(['id' => $secondSection, 'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'name' => 'C']);
    DB::table('cemetery_blocks')->insert(['id' => $secondBlock, 'municipal_id' => $tenant, 'section_id' => $secondSection, 'name' => 'D']);
    DB::table('cemetery_plots')->insert([...$plotData, 'id' => $secondPlot, 'block_id' => $secondBlock, 'name' => 'Plot 1', 'type' => 'lawn_lot', 'occupancy_mode' => 'single']);
    foreach ([$tenant, $other] as $owner) {
        $outsideSite = (string) Str::ulid();
        $outsideSection = (string) Str::ulid();
        $outsideBlock = (string) Str::ulid();
        DB::table('cemetery_sites')->insert(['id' => $outsideSite, 'municipal_id' => $owner, 'name' => 'OUTSIDE']);
        DB::table('cemetery_sections')->insert(['id' => $outsideSection, 'municipal_id' => $owner, 'cemetery_site_id' => $outsideSite, 'name' => 'A']);
        DB::table('cemetery_blocks')->insert(['id' => $outsideBlock, 'municipal_id' => $owner, 'section_id' => $outsideSection, 'name' => 'B']);
        $outsidePlot = (string) Str::ulid();
        DB::table('cemetery_plots')->insert([...$plotData, 'id' => $outsidePlot, 'municipal_id' => $owner, 'cemetery_site_id' => $outsideSite, 'block_id' => $outsideBlock, 'name' => 'Plot 1', 'type' => 'lawn_lot', 'occupancy_mode' => 'single']);
    }
    $read = new \App\Core\Cemetery\Actions\Maps\GetCemeteryMapAction;
    $regularLocation = $read->locate($tenant, $site, $regular);
    $check($regularLocation['mapping_target'] === ['id' => $regular, 'label' => 'Plot 1', 'is_apartment' => false], 'A regular plot must be its own capture target.');
    $check($regularLocation['section_name'] === 'A' && $regularLocation['block_name'] === 'B', 'Capture context is missing section or block.');
    $check($read->locate($tenant, $site, $plot)['precision'] === 'unmapped', 'Missing locations should not invent coordinates.');
    $action->execute($tenant, $site, $actor, new MapLocationDto('section', $section, [[121.85, 13.318]], 2, 'Restore section'));
    $check($read->locate($tenant, $site, $child)['precision'] === 'section', 'Section fallback failed.');
    $action->execute($tenant, $site, $actor, new MapLocationDto('block', $block, [[121.85, 13.318]], 0, 'Block pin'));
    $check($read->locate($tenant, $site, $child)['precision'] === 'block', 'Block fallback failed.');
    $action->execute($tenant, $site, $actor, new MapLocationDto('plot', $plot, [[121.85, 13.318]], 0, 'Container pin'));
    $nicheLocation = $read->locate($tenant, $site, $child);
    $check($nicheLocation['precision'] === 'plot', 'Child niche must use container location.');
    $check($nicheLocation['label'] === 'Niche' && $nicheLocation['mapping_target'] === ['id' => $plot, 'label' => 'Apartment', 'is_apartment' => true], 'Capture target must be the apartment while preserving the niche label.');
    $reject(fn () => $action->execute($tenant, $site, $actor, new MapLocationDto('plot', $child, [[121, 13]], 0, 'Invalid child pin')), Illuminate\Validation\ValidationException::class);
    $reject(fn () => $read->locate($other, $site, $child), Illuminate\Database\Eloquent\ModelNotFoundException::class);
    $check(count($read->execute($tenant, $site)['backgrounds']) === 1, 'Viewers should only receive active backgrounds.');
    DB::statement('CREATE TABLE cemetery_decedents (id char(26) PRIMARY KEY, municipal_id char(26), first_name text, middle_name text, last_name text, suffix text, memorial_name text, registry_number text, deleted_at timestamp)');
    DB::statement('ALTER TABLE cemetery_interments ADD COLUMN decedent_id char(26)');
    $decedent = (string) Str::ulid();
    $interment = (string) Str::ulid();
    DB::table('cemetery_decedents')->insert(['id' => $decedent, 'municipal_id' => $tenant, 'first_name' => 'Pedro', 'last_name' => 'Santos']);
    DB::table('cemetery_interments')->insert(['id' => $interment, 'municipal_id' => $tenant, 'plot_id' => $child, 'decedent_id' => $decedent]);
    $check(count($read->search($tenant, $site, 'Pedro Santos')) === 1, 'Full-name lookup failed.');
    $plotsOf = fn (array $hits) => array_column($hits, 'plot_id');
    $check(count($read->search($tenant, $site, 'Plot 1')) === 2, 'Search included plots from another site or tenant.');
    $check($plotsOf($read->search($tenant, $site, 'Plot 1', sectionId: $section)) === [$regular], 'Plot name search ignored the section.');
    $check($plotsOf($read->search($tenant, $site, 'Plot 1', blockId: $secondBlock)) === [$secondPlot], 'Plot name search ignored the block.');
    $check($plotsOf($read->search($tenant, $site, '1', blockId: $block)) === [$regular], 'A single digit should be accepted as a lot search.');
    $check($read->search($tenant, $site, 'Plot 1', sectionId: $section, blockId: $secondBlock) === [], 'Mismatched section and block should yield no matches.');
    $check($read->search($tenant, $site, 'Plot 1', blockId: $outsideBlock) === [], 'Cross-tenant block filter leaked results.');
    $check($plotsOf($read->search($tenant, $site, '', sectionId: $section, blockId: $block)) === [$plot, $regular], 'Area-only search must list physical lots, not every niche.');
    $check($plotsOf($read->search($tenant, $site, '', sectionId: $section, blockId: $block, unmappedOnly: true)) === [$regular], 'Section or block fallback should not count as a saved plot pin.');
    $nameHits = $read->search($tenant, $site, 'Pedro Santos', sectionId: $section, blockId: $block);
    $check($plotsOf($nameHits) === [$child] && $nameHits[0]['section_name'] === 'A' && $nameHits[0]['block_name'] === 'B' && $nameHits[0]['plot_label'] === 'Niche', 'Decedent results are missing the plot and area context.');
    $check($read->search($tenant, $site, 'Pedro Santos', sectionId: $secondSection) === [], 'Decedent search ignored the area.');
    $check($read->search($tenant, $site, 'Pedro Santos', unmappedOnly: true) === [], 'A niche should be mapped when the apartment has a pin.');
    $action->execute($tenant, $site, $actor, new MapLocationDto('plot', $plot, [], 1, 'Unlink apartment pin'), true);
    $check($plotsOf($read->search($tenant, $site, 'Pedro Santos', sectionId: $section, blockId: $block, unmappedOnly: true)) === [$child], 'An unlinked apartment pin should make its niche unmapped again.');
    $check($plotsOf($read->search($tenant, $site, 'Plot 1', sectionId: $section, unmappedOnly: true)) === [$regular], 'Unmapped-only lot search must include unmapped physical plots.');
    $check(count($read->locate($tenant, $site, $child)['occupants']) === 1, 'Active occupant lookup failed.');
    DB::table('cemetery_interments')->where('id', $interment)->update(['ended_at' => now()]);
    $check($read->search($tenant, $site, 'Pedro Santos') === [], 'Ended interment appeared in active map search.');
    $walking = new GetWalkingNetworkAction;
    $saveWalking = new SaveWalkingNetworkAction;
    $check($walking->execute($tenant, $site) === ['version' => 0, 'markers' => [], 'walkways' => [], 'plot_access' => []], 'An unmapped site should start with an empty walking network.');
    $gate = (string) Str::uuid();
    $access = (string) Str::uuid();
    $edge = ['id' => (string) Str::uuid(), 'start_id' => $gate, 'end_id' => $access, 'points' => [[121.851, 13.318]]];
    $network = [
        'reason' => 'Verified walkway',
        'version' => 0,
        'markers' => [
            ['id' => $gate, 'kind' => 'gate', 'label' => 'Main Gate', 'point' => [121.85, 13.318]],
            ['id' => $access, 'kind' => 'junction', 'label' => 'Apartment access', 'point' => [121.851, 13.319]],
        ],
        'walkways' => [$edge],
        'plot_access' => [['plot_id' => $plot, 'marker_id' => $access]],
    ];
    $savedNetwork = $saveWalking->execute($tenant, $site, $actor, $network);
    $check($savedNetwork['version'] === 1 && $walking->execute($tenant, $site)['plot_access'][0]->marker_id === $access, 'The network and apartment access link did not persist.');
    $check(DB::table('activity_log')->where('event', 'walking_network_saved')->exists(), 'Walking network audit missing.');
    $check($read->locate($tenant, $site, $plot)['precision'] === 'block', 'A walking access point cannot replace a plot pin or fallback.');
    $reject(fn () => $saveWalking->execute($tenant, $site, $actor, $network), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $reject(fn () => $saveWalking->execute($other, $site, $actor, $network), Symfony\Component\HttpKernel\Exception\HttpException::class);
    $reject(fn () => $walking->execute($other, $site), Illuminate\Database\Eloquent\ModelNotFoundException::class);
    $reject(fn () => $saveWalking->execute($tenant, $site, $actor, [...$network, 'version' => 1, 'walkways' => [
        $edge, [...$edge, 'id' => (string) Str::uuid(), 'start_id' => $access, 'end_id' => $gate],
    ]]), Illuminate\Validation\ValidationException::class);
    $reject(fn () => $saveWalking->execute($tenant, $site, $actor, [...$network, 'version' => 1, 'markers' => [$network['markers'][0]]]), Illuminate\Validation\ValidationException::class);
    foreach ([$child, $outsidePlot] as $invalidPlot) {
        $reject(fn () => $saveWalking->execute($tenant, $site, $actor, [...$network, 'version' => 1, 'plot_access' => [
            ['plot_id' => $invalidPlot, 'marker_id' => $access],
        ]]), Illuminate\Validation\ValidationException::class);
    }
    $check($walking->execute($tenant, $site)['version'] === 1, 'Rejected changes must not modify the network.');
    DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
    $walkingMigration->down();
    $migration->down();
    $migration->up();
    $walkingMigration->up();
    $check(DB::table('cemetery_sections')->count() === 4, 'Rollback altered core records.');
    echo "PASS: {$checks} mapping checks; isolated fixtures rolled back.\n";
} finally {
    DB::rollBack();
}
