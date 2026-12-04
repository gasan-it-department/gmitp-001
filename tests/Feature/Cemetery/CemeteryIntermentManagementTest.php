<?php

use App\Core\Cemetery\Actions\Decedents\GetDecedentProfileAction;
use App\Core\Cemetery\Actions\Maps\StoreMapBackgroundAction;
use App\Core\Cemetery\Dto\Maps\MapBackgroundDto;
use App\Core\Cemetery\Models\CemeteryMapBackground;
use App\Core\Cemetery\Models\CemeteryWalkingNetwork;
use App\Core\Municipality\Models\Municipality;
use App\Core\Users\Models\Permission;
use App\Core\Users\Models\User;
use App\External\Api\Resources\Cemetery\Decedents\DecedentDetailsResource;
use App\Http\Middleware\Admin\AdminGuardMiddleware;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\Municipality\SetMunicipalityContext;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    Schema::create('municipalities', function (Blueprint $table) {
        $table->ulid('id')->primary();
        $table->string('psgc_municipal_id')->nullable();
        $table->string('name');
        $table->string('slug')->unique();
        $table->string('municipal_code')->unique();
        $table->boolean('is_active')->default(false);
        $table->string('zip_code')->nullable();
        $table->timestamps();
        $table->softDeletes();
    });
    Schema::create('users', function (Blueprint $table) {
        $table->ulid('id')->primary();
        $table->string('full_name')->nullable();
        $table->timestamps();
    });
    Schema::create('psgc_municipalities', function (Blueprint $table) {
        $table->id();
    });
    Schema::create('psgc_barangays', function (Blueprint $table) {
        $table->id();
        $table->unsignedBigInteger('municipality_id');
        $table->string('psgc_code', 20)->unique();
        $table->string('name');
    });
    Schema::create('media', function (Blueprint $table) {
        $table->id();
        $table->string('model_type');
        $table->ulid('model_id');
        $table->uuid('uuid')->nullable()->unique();
        $table->string('collection_name');
        $table->string('name');
        $table->string('file_name');
        $table->string('mime_type')->nullable();
        $table->string('disk');
        $table->string('conversions_disk')->nullable();
        $table->unsignedBigInteger('size');
        $table->json('manipulations');
        $table->json('custom_properties');
        $table->json('generated_conversions');
        $table->json('responsive_images');
        $table->unsignedInteger('order_column')->nullable();
        $table->timestamps();
    });
    Schema::create('activity_log', function (Blueprint $table) {
        $table->id();
        $table->string('log_name')->nullable()->index();
        $table->text('description');
        $table->nullableUlidMorphs('subject', 'subject');
        $table->string('event')->nullable();
        $table->nullableUlidMorphs('causer', 'causer');
        $table->json('attribute_changes')->nullable();
        $table->json('properties')->nullable();
        $table->timestamps();
    });

    $this->migrations = [
        require database_path('migrations/2026_06_14_000001_create_cemetery_decedents_table.php'),
        require database_path('migrations/2026_06_14_000002_create_cemetery_sites_table.php'),
        require database_path('migrations/2026_06_14_000003_create_cemetery_sections_table.php'),
        require database_path('migrations/2026_06_14_000004_create_cemetery_blocks_table.php'),
        require database_path('migrations/2026_06_14_000005_create_cemetery_plots_table.php'),
        require database_path('migrations/2026_06_14_000007_create_cemetery_unidentified_details_table.php'),
        require database_path('migrations/2026_06_14_000008_create_cemetery_plot_deeds_table.php'),
        require database_path('migrations/2026_06_14_000009_create_cemetery_interments_table.php'),
        require database_path('migrations/2026_06_14_000010_create_cemetery_service_requests_table.php'),
        require database_path('migrations/2026_06_15_000001_add_cemetery_decedent_registration_fields.php'),
        require database_path('migrations/2026_06_15_000002_create_cemetery_decedent_documents_table.php'),
        require database_path('migrations/2026_06_15_000003_create_cemetery_interment_readiness_overrides_table.php'),
    ];

    $this->migrations[] = require database_path('migrations/2026_11_24_000001_support_historical_cemetery_encoding.php');
    $this->migrations[] = require database_path('migrations/2026_11_24_000002_add_historical_requester_to_interments.php');
    foreach ($this->migrations as $migration) {
        $migration->up();
    }

    $this->gasan = intermentMunicipality('1', 'Gasan', 'gasan', 'GAS', '4905');
    $this->boac = intermentMunicipality('2', 'Boac', 'boac', 'BOA', '4900');

    app()->instance('municipal_id', $this->gasan->id);
    app()->instance('current_municipality', $this->gasan);

    activity()->disableLogging();
    $this->withoutMiddleware();
});

afterEach(function () {
    activity()->enableLogging();

    foreach (array_reverse($this->migrations) as $migration) {
        $migration->down();
    }

    Schema::dropIfExists('activity_log');
    Schema::dropIfExists('media');
    Schema::dropIfExists('psgc_barangays');
    Schema::dropIfExists('psgc_municipalities');
    Schema::dropIfExists('users');
    Schema::dropIfExists('municipalities');
});

it('shows the public cemetery overview and live verified interments only for visible sites', function () {
    $this->withoutVite();
    Schema::create('cemetery_map_backgrounds', function (Blueprint $t) {
        $t->ulid('id')->primary(); $t->ulid('municipal_id'); $t->ulid('cemetery_site_id'); $t->string('category'); $t->string('format');
        $t->boolean('active'); $t->boolean('local_only'); $t->string('name'); $t->text('bounds')->nullable(); $t->string('attribution')->nullable();
        $t->unsignedInteger('version')->default(1);
        $t->ulid('created_by')->nullable();
        $t->timestamps();
    });
    Schema::create('cemetery_map_locations', function (Blueprint $t) {
        $t->ulid('municipal_id'); $t->ulid('cemetery_site_id'); $t->string('kind'); $t->ulid('plot_id')->nullable(); $t->ulid('block_id')->nullable(); $t->ulid('section_id')->nullable(); $t->text('points');
    });
    Schema::table('cemetery_plots', fn (Blueprint $t) => $t->unique(['id', 'municipal_id', 'cemetery_site_id'], 'cem_plots_map_owner_unique'));
    $walking = require database_path('migrations/2026_11_20_000001_create_cemetery_walking_network_tables.php');
    $walking->up();
    $migration = require database_path('migrations/2026_11_24_000003_create_cemetery_locator_publications.php');
    $migration->up();
    $visibility = require database_path('migrations/2026_11_25_000001_add_locator_visibility_to_cemetery_sites.php');
    $visibility->up();
    try {
        $tenant = $this->gasan->id;
        $site = intermentSite($tenant, 'Central');
        $section = intermentSection($tenant, $site, 'A');
        $block = intermentBlock($tenant, $section, 'B');
        $plot = intermentPlot($tenant,$site,$block,'BlueLot','occupied');
        $wall = intermentPlot($tenant,$site,$block,'Apartment 1','available','slotted');
        DB::table('cemetery_plots')->where('id',$plot)->update(['parent_plot_id'=>$wall]);
        $outline = [[121.84, 13.30], [121.87, 13.30], [121.87, 13.33], [121.84, 13.33]];
        $sectionOutline = [[121.84, 13.30], [121.855, 13.30], [121.855, 13.32], [121.84, 13.32]];
        $location = ['municipal_id' => $tenant, 'cemetery_site_id' => $site];
        DB::table('cemetery_map_locations')->insert($location + ['kind' => 'site', 'points' => json_encode($outline)]);
        DB::table('cemetery_map_locations')->insert($location + ['kind' => 'section', 'section_id' => $section, 'points' => json_encode($sectionOutline)]);
        DB::table('cemetery_map_locations')->insert($location + ['kind' => 'plot', 'plot_id' => $wall, 'points' => '[[121.85,13.31]]']);
        DB::table('cemetery_map_locations')->insert($location + ['kind' => 'plot', 'plot_id' => $plot, 'points' => '[[121.851,13.31]]']);
        $hiddenSite = intermentSite($tenant, 'Unpublished cemetery');
        DB::table('cemetery_map_locations')->insert([
            'municipal_id' => $tenant, 'cemetery_site_id' => $hiddenSite, 'kind' => 'site', 'points' => json_encode($outline),
        ]);
        $pedro = intermentVerifiedDecedent($tenant, 'Santos', 'Pedro');
        $record = intermentRecord($tenant, $pedro, $plot, '2020-01-01', ['historical_requester' => '{"name":"Private requester"}']);
        CemeteryWalkingNetwork::create([
            'cemetery_site_id' => $site, 'municipal_id' => $tenant, 'version' => 1,
            'markers' => [
                ['id' => 'gate', 'kind' => 'gate', 'label' => 'Entry', 'note' => 'Staff only', 'point' => [121.85, 13.31]],
                ['id' => 'chapel', 'kind' => 'landmark', 'label' => 'Chapel', 'note' => 'Staff only', 'point' => [121.86, 13.32]],
                ['id' => 'junction', 'kind' => 'junction', 'label' => 'Staff junction label', 'point' => [121.85, 13.32]],
            ],
            'walkways' => [
                ['id' => 'entrance-path', 'start_id' => 'gate', 'end_id' => 'junction', 'points' => [[121.851, 13.315]]],
                ['id' => 'chapel-path', 'start_id' => 'junction', 'end_id' => 'chapel', 'points' => []],
            ],
        ]);
        DB::table('cemetery_map_walkway_access')->insert([
            'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'plot_id' => $wall, 'marker_id' => 'chapel',
        ]);
        $base = '/'.$this->gasan->slug.'/cemetery';
        $review = $base.'/admin/sites/'.$site.'/locator-review';
        $url = $base.'/locator?q=ped';
        $empty = fn (Assert $p) => $p->component('Cemetery/Public/GraveLocator')->has('results', 0);
        $hidden = fn (Assert $p) => $empty($p)->where('available', false)->has('cemeteries', 0)->has('walkingBySite', 0)->has('images', 0);
        expect(Schema::hasTable('cemetery_locator_publications'))->toBeFalse();
        $this->get($base.'/locator')->assertInertia($hidden);
        $this->get($url)->assertInertia($hidden);
        $user = intermentStaffUser();
        $user->municipal_id = $tenant;
        $this->actingAs($user);
        $page = $this->get($review.'?q=ped')->assertOk();
        $row = $page->original->getData()['page']['props']['rows'][0];
        expect($row['preview']['precision'])->toBe('Apartment location')
            ->and($row['preview']['points'])->toBe([[121.85,13.31]])
            ->and($row['preview']['walkway_access_id'])->toBe('chapel');
        $this->post($review)->assertRedirect();
        auth()->forgetGuards();
        $this->assertGuest();
        $this->get($base.'/locator')->assertInertia(fn (Assert $p) => $empty($p)
            ->where('available', true)
            ->where('q', '')
            ->has('cemeteries', 1)
            ->where('cemeteries.0.id', $site)
            ->where('cemeteries.0.name', 'Central')
            ->where('cemeteries.0.boundary', $outline)
            ->where('cemeteries.0.sections', [['label' => 'A', 'points' => $sectionOutline]])
            ->where('cemeteries.0.pins', [['point' => [121.85, 13.31], 'label' => 'A / B / Apartment 1']])
            ->has("walkingBySite.$site.markers", 3)
            ->has("walkingBySite.$site.walkways", 2));
        $this->actingAs($user);
        $this->get($url)->assertInertia(fn(Assert $p) => $p->has('results',1)->where('results.0.name','Pedro Santos')->missing('results.0.historical_requester')->missing('results.0.registry_number'));
        $this->get($url)->assertInertia(fn (Assert $p) => $p
            ->where('results.0.walkway_access_id', 'chapel')
            ->missing('results.0.plot_id')
            ->has("walkingBySite.$site.markers", 3)
            ->where("walkingBySite.$site.markers.0.label", 'Main Gate')
            ->where("walkingBySite.$site.markers.1.label", 'Chapel')
            ->where("walkingBySite.$site.markers.1.point", [121.86, 13.32])
            ->where("walkingBySite.$site.markers.2.label", 'Walkway access point')
            ->missing("walkingBySite.$site.markers.1.note")
            ->has("walkingBySite.$site.walkways", 2)
            ->where("walkingBySite.$site.walkways.0.points", [[121.851, 13.315]])
            ->missing("walkingBySite.$site.walkways.0.id")
            ->missing("walkingBySite.$site.plot_access"));
        DB::table('cemetery_map_locations')->where('plot_id', $wall)->update(['points' => '[[121.86,13.32]]']);
        $this->get($url)->assertInertia(fn (Assert $p) => $p->where('results.0.points', [[121.86, 13.32]])
            ->where('cemeteries.0.pins.0.point', [121.86, 13.32]));
        DB::table('cemetery_map_locations')->where('plot_id', $wall)->update(['points' => '[]']);
        $this->get($url)->assertInertia(fn (Assert $p) => $p->where('results.0.precision', 'Section area only')
            ->has('cemeteries.0.pins', 0));
        DB::table('cemetery_map_locations')->where('section_id', $section)->delete();
        $this->get($url)->assertInertia(fn (Assert $p) => $p->where('results.0.precision', 'Not mapped')->has('results.0.points', 0)
            ->where('results.0.walkway_access_id', null)->has("walkingBySite.$site.walkways", 2));
        DB::table('cemetery_decedents')->where('id', $pedro)->update(['last_name' => 'Garcia']);
        $this->get($base.'/locator?q=Santos+Pedro')->assertInertia($empty);
        $this->get($base.'/locator?q=garcia+pedro')->assertInertia(fn (Assert $p) => $p->where('results.0.name', 'Pedro Garcia'));
        app()->instance('municipal_id', $this->boac->id);
        $this->get('/'.$this->boac->slug.'/cemetery/locator')->assertInertia($hidden);
        app()->instance('municipal_id', $tenant);
        $this->get($base.'/locator?q=BlueLot')->assertInertia($empty);
        $otherPlot = intermentPlot($tenant,$site,$block,'Lot 2','occupied');
        intermentRecord($tenant, intermentVerifiedDecedent($tenant,'Santos','Maria'), $otherPlot,'2020-01-01');
        $this->get($base.'/locator?q=Maria')->assertInertia(fn(Assert $p) => $p->has('results',1)->where('results.0.precision','Not mapped'));
        $draft = intermentVerifiedDecedent($tenant, 'Santos', 'Draft');
        DB::table('cemetery_decedents')->where('id', $draft)->update(['registration_status' => 'draft']);
        intermentRecord($tenant, $draft, $otherPlot, '2020-01-01');
        $this->get($base.'/locator?q=Draft')->assertInertia($empty);
        $this->get($base.'/locator?q=%25%25')->assertInertia($empty);
        $image = (string) Str::ulid();
        DB::table('cemetery_map_backgrounds')->insert(['id'=>$image,'municipal_id'=>$tenant,'cemetery_site_id'=>$site,'category'=>'satellite','format'=>'image','name'=>'Test','active'=>true,'local_only'=>true]);
        $this->patch($review.'/images/'.$image,['publish'=>true])->assertNotFound();
        $this->get($base.'/locator/images/'.$image)->assertNotFound();

        Storage::fake('local');
        config(['cemetery.map_disk' => 'local', 'media-library.queue_connection_name' => 'sync']);
        $publicImage = CemeteryMapBackground::query()->create([
            'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'category' => 'satellite',
            'format' => 'image', 'name' => 'Approved reference', 'active' => true, 'local_only' => false,
            'bounds' => [121.84, 13.30, 121.86, 13.33],
        ]);
        $media = $publicImage->addMedia(UploadedFile::fake()->image('reference.png', 3200, 1600))->toMediaCollection('map_reference');
        $conversion = CemeteryMapBackground::LOCATOR_CONVERSION;
        expect($media->fresh()->hasGeneratedConversion($conversion))->toBeTrue()
            ->and(array_slice(getimagesize($media->getPath()), 0, 2))->toBe([3200, 1600])
            ->and(array_slice(getimagesize($media->getPath($conversion)), 0, 2))->toBe([2560, 1280]);
        expect($media->disk)->toBe('local');
        $s3 = Storage::fake('s3');
        config(['cemetery.map_disk' => 's3']);
        $imageUrl = $base.'/locator/images/'.$publicImage->id;
        $staffPreviewUrl = route('cemetery-sites.map.background.file', [
            'cemetery_site_id' => $site, 'background_id' => $publicImage->id, 'municipality' => $this->gasan->slug,
        ]);
        $originalPreviewUrl = $staffPreviewUrl.(str_contains($staffPreviewUrl, '?') ? '&' : '?').'full_resolution=1';
        $this->get($staffPreviewUrl)->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->get($originalPreviewUrl)->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->get($base.'/locator')->assertInertia(fn (Assert $p) => $p->has('images', 0));
        $this->patch($review.'/images/'.$publicImage->id, ['publish' => true])->assertRedirect();
        $this->get($base.'/locator')->assertInertia(fn (Assert $p) => $empty($p)->has('images', 1)
            ->where('images.0.name', 'Approved reference'));
        $this->get($imageUrl)->assertOk()->assertHeader('Content-Type', 'image/webp');
        $actor = Mockery::mock(User::class)->makePartial();
        $actor->municipal_id = $tenant;
        $actor->shouldReceive('can')->with('cemetery.maps.manage')->andReturn(true);
        $actor->shouldReceive('getMorphClass')->andReturn($user->getMorphClass());
        $backgrounds = new StoreMapBackgroundAction;
        $backgrounds->activate($tenant, $site, $publicImage->id, $actor, 1, false, 'Hide editor background');
        $this->get($imageUrl)->assertOk()->assertHeader('Content-Type', 'image/webp');
        $backgrounds->activate($tenant, $site, $publicImage->id, $actor, 2, true, 'Show editor background');
        $this->get($imageUrl)->assertOk()->assertHeader('Content-Type', 'image/webp');
        Storage::disk('local')->delete($media->getPathRelativeToRoot($conversion));
        $this->get($imageUrl)->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->get($staffPreviewUrl)->assertOk()->assertHeader('Content-Type', 'image/png');
        DB::table('cemetery_interments')->where('id',$record)->update(['ended_at'=>now()]);
        $this->get($url)->assertInertia($empty);
        $this->delete($review)->assertRedirect();
        $this->get($base.'/locator')->assertInertia($hidden);
        $this->get($base.'/locator?q=Maria')->assertInertia($hidden);
        $this->get($imageUrl)->assertNotFound();
        DB::table('cemetery_decedents')->where('first_name', 'Maria')->update(['last_name' => 'Reyes']);
        $this->get($review.'?q=Maria')->assertInertia(fn (Assert $p) => $p
            ->where('siteName', 'Central')
            ->where('visible', false)
            ->where('more', false)
            ->has('rows', 1)
            ->has('previewWalking.markers', 3)
            ->has('previewWalking.walkways', 2)
            ->missing('previewWalking.markers.0.note')
            ->where('publishedImages.0.url', $staffPreviewUrl));
        $this->get($staffPreviewUrl)->assertOk();
        $this->post($review)->assertRedirect();
        $this->get($base.'/locator?q=Maria')->assertInertia(fn (Assert $p) => $p->has('results', 1)->where('results.0.name', 'Maria Reyes')->where('available', true));
        $this->get($imageUrl)->assertOk();
        $backgrounds->activate($tenant, $site, $publicImage->id, $actor, 3, false, 'Hide editor background again');
        Storage::disk('local')->delete($media->getPathRelativeToRoot());
        expect(fn () => $backgrounds->activate($tenant, $site, $publicImage->id, $actor, 4, true, 'Try to restore background'))
            ->toThrow(\Illuminate\Validation\ValidationException::class);
        expect($publicImage->fresh()->active)->toBeFalse();

        $cloudImage = $backgrounds->execute($tenant, $site, $actor, new MapBackgroundDto([
            'name' => 'Private S3 reference', 'category' => 'clean', 'format' => 'image', 'local_only' => false,
            'bounds' => $publicImage->bounds,
        ], UploadedFile::fake()->image('cloud-reference.png', 3200, 1600)));
        $cloudMedia = $cloudImage->getFirstMedia('map_reference');
        expect($cloudMedia->disk)->toBe('s3')
            ->and($cloudMedia->conversions_disk)->toBe('s3');
        $cloudPath = $cloudMedia->getPathRelativeToRoot();
        $cloudConversion = $cloudMedia->getPathRelativeToRoot($conversion);
        expect($cloudPath)->toBe("$tenant/cemetery/maps/$site/{$cloudImage->id}/{$cloudMedia->id}/cloud-reference.png");
        $s3->assertExists([$cloudPath, $cloudConversion]);
        Storage::disk('local')->assertMissing($cloudPath);

        $cloudUrl = $base.'/locator/images/'.$cloudImage->id;
        $cloudStaffUrl = route('cemetery-sites.map.background.file', [
            'cemetery_site_id' => $site, 'background_id' => $cloudImage->id, 'municipality' => $this->gasan->slug,
        ]);
        $cloudOriginalUrl = $cloudStaffUrl.(str_contains($cloudStaffUrl, '?') ? '&' : '?').'full_resolution=1';
        $this->get($cloudUrl)->assertNotFound();
        $this->actingAs($actor);
        $this->get($cloudStaffUrl)->assertOk()->assertHeader('Content-Type', 'image/webp')
            ->assertStreamedContent($s3->get($cloudConversion));
        $this->get($cloudOriginalUrl)->assertOk()->assertHeader('Content-Type', 'image/png')
            ->assertStreamedContent($s3->get($cloudPath));
        $backgrounds->activate($tenant, $site, $cloudImage->id, $actor, 1, true, 'Activate cloud reference');
        $this->patch($review.'/images/'.$cloudImage->id, ['publish' => true])->assertRedirect();
        auth()->forgetGuards();
        $this->assertGuest();
        $this->get($cloudUrl)->assertOk()->assertHeader('Content-Type', 'image/webp')
            ->assertStreamedContent($s3->get($cloudConversion));
        $s3->delete($cloudConversion);
        $this->get($cloudUrl)->assertOk()->assertHeader('Content-Type', 'image/png')
            ->assertStreamedContent($s3->get($cloudPath));
        $this->actingAs($user);
        $this->patch($review.'/images/'.$cloudImage->id, ['publish' => false])->assertRedirect();
        $this->get($cloudUrl)->assertNotFound();
        $s3->assertExists($cloudPath);
    } finally {
        $visibility->down();
        $migration->down();
        $walking->down();
        Schema::dropIfExists('cemetery_map_locations'); Schema::dropIfExists('cemetery_map_backgrounds');
    }
});

it('loads map plot targets only for a specific block and keeps saved pin labels', function () {
    $this->withMiddleware();
    $this->withoutMiddleware([SetMunicipalityContext::class, AdminGuardMiddleware::class, HandleInertiaRequests::class]);
    $permissions = require database_path('migrations/2025_12_16_160234_create_permission_tables.php');
    $permissions->up();
    Schema::table('cemetery_blocks', fn (Blueprint $table) => $table->ulid('cemetery_site_id')->nullable());
    Schema::create('cemetery_map_backgrounds', function (Blueprint $table) {
        $table->ulid('municipal_id');
        $table->ulid('cemetery_site_id');
        $table->timestamp('created_at')->nullable();
    });
    Schema::create('cemetery_map_locations', function (Blueprint $table) {
        $table->ulid('municipal_id');
        $table->ulid('cemetery_site_id');
        $table->string('kind');
        $table->ulid('plot_id');
        $table->ulid('block_id')->nullable();
        $table->ulid('section_id')->nullable();
        $table->json('points');
    });

    try {
        $tenant = $this->gasan->id;
        $site = intermentSite($tenant, 'Primary Cemetery');
        $section = intermentSection($tenant, $site, 'Section A');
        $block = intermentBlock($tenant, $section, 'General');
        $otherBlock = intermentBlock($tenant, $section, 'Extension');
        DB::table('cemetery_blocks')->whereIn('id', [$block, $otherBlock])->update(['cemetery_site_id' => $site]);
        $plot = intermentPlot($tenant, $site, $block, 'Lot 1', 'occupied');
        $wall = intermentPlot($tenant, $site, $block, 'Apartment A', 'available', 'slotted');
        $niche = intermentPlot($tenant, $site, $block, 'Niche A1', 'available');
        DB::table('cemetery_plots')->where('id', $niche)->update(['parent_plot_id' => $wall]);
        intermentPlot($tenant, $site, $otherBlock, 'Lot 1', 'available');
        DB::table('cemetery_map_locations')->insert([
            'municipal_id' => $tenant, 'cemetery_site_id' => $site, 'kind' => 'plot',
            'plot_id' => $plot, 'points' => '[[121.85,13.31]]',
        ]);

        $otherSite = intermentSite($tenant, 'Other Cemetery');
        $outsideBlock = intermentBlock($tenant, intermentSection($tenant, $otherSite, 'Section A'), 'General');
        DB::table('cemetery_blocks')->where('id', $outsideBlock)->update(['cemetery_site_id' => $otherSite]);

        $staff = intermentStaffUser();
        $staff->municipal_id = $tenant;
        $staff->givePermissionTo(Permission::findOrCreate('cemetery.access', 'web'));
        $this->actingAs($staff);
        $map = "/api/cemetery-sites/$site/map";
        $summary = $this->getJson($map)->assertOk()->assertJsonCount(4, 'data.targets')
            ->assertJsonPath('data.locations.0.plot_label', 'Lot 1')
            ->assertJsonPath('data.locations.0.plot_block_id', $block);
        expect(array_column($summary->json('data.targets'), 'kind'))->not->toContain('plot');
        $this->getJson("$map/blocks/$block/targets")->assertForbidden();
        $staff->givePermissionTo(Permission::findOrCreate('cemetery.maps.manage', 'web'));
        $inventory = $this->getJson("$map/blocks/$block/targets")->assertOk()->assertJsonCount(2, 'data')->json('data');
        expect(array_column($inventory, 'id'))->toEqualCanonicalizing([$plot, $wall]);
        $this->getJson("$map/blocks/$outsideBlock/targets")->assertNotFound();
        $this->getJson("$map/locate/$niche")->assertOk()
            ->assertJsonPath('data.section_id', $section)
            ->assertJsonPath('data.block_id', $block)
            ->assertJsonPath('data.mapping_target.id', $wall);

        app()->instance('municipal_id', $this->boac->id);
        $this->getJson("$map/blocks/$block/targets")->assertForbidden();
    } finally {
        Schema::dropIfExists('cemetery_map_locations');
        Schema::dropIfExists('cemetery_map_backgrounds');
        $permissions->down();
    }
});

it('lists active interments only for the selected Site workspace', function () {
    $selectedSite = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $siblingSite = intermentSite($this->gasan->id, 'TIGUION CEMETERY');
    $selectedBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $selectedSite, 'NEW ANNEX'), 'GENERAL');
    $siblingBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $siblingSite, 'OLD AREA'), 'GENERAL');
    $selectedPlot = intermentPlot($this->gasan->id, $selectedSite, $selectedBlock, 'LOT 701', 'occupied');
    $siblingPlot = intermentPlot($this->gasan->id, $siblingSite, $siblingBlock, 'LOT 999', 'occupied');
    $selectedDecedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOKU');
    $siblingDecedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOHAN');

    intermentRecord($this->gasan->id, $selectedDecedent, $selectedPlot, '2026-06-20');
    intermentRecord($this->gasan->id, $siblingDecedent, $siblingPlot, '2026-06-21');

    $this->get(route('cemetery.admin.sites.workspace.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $selectedSite,
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Cemetery/Admin/Site/Workspace/CemeterySiteWorkspace')
            ->has('interments.data', 1)
            ->where('interments.data.0.decedent_id', $selectedDecedent)
            ->where('interments.data.0.plot_label', 'LOT 701')
            ->where('interments.data.0.section_name', 'NEW ANNEX')
            ->where('interments.data.0.block_name', 'GENERAL'));
});

it('filters the active interment worklist by name, area, lot, niche and shared apartment pin', function () {
    $tenant = $this->gasan->id;
    $site = intermentSite($tenant, 'GASAN CENTRAL');
    $sectionA = intermentSection($tenant, $site, 'SECTION A');
    $sectionB = intermentSection($tenant, $site, 'SECTION B');
    $blockA = intermentBlock($tenant, $sectionA, 'GENERAL');
    $blockB = intermentBlock($tenant, $sectionB, 'GENERAL');
    $lotA = intermentPlot($tenant, $site, $blockA, 'LOT 1', 'occupied');
    $lotB = intermentPlot($tenant, $site, $blockB, 'LOT 1', 'occupied');
    $apartment = intermentPlot($tenant, $site, $blockA, 'APARTMENT NORTH', null, 'slotted', 2, 'apartment_niche');
    $niche = intermentPlot($tenant, $site, $blockA, 'APARTMENT NORTH', 'occupied', 'single', 1, 'apartment_niche');
    DB::table('cemetery_plots')->where('id', $niche)->update(['parent_plot_id' => $apartment, 'level' => 1, 'row' => 'R1', 'position' => 'N1']);

    $pedro = intermentRecord($tenant, intermentVerifiedDecedent($tenant, 'SANTOS', 'PEDRO'), $lotA, '2020-01-01');
    intermentRecord($tenant, intermentVerifiedDecedent($tenant, 'SANTOS', 'PEDRO'), $lotB, '2020-01-02');
    $maria = intermentRecord($tenant, intermentVerifiedDecedent($tenant, 'SANTOS', 'MARIA'), $niche, '2020-01-03');
    intermentRecord($tenant, intermentVerifiedDecedent($tenant, 'SANTOS', 'FORMER'), $lotA, '2019-01-01', ['ended_at' => now()]);

    $get = fn (array $query) => $this->get(route('cemetery.admin.sites.workspace.page', [
        'municipality' => $this->gasan->slug, 'cemetery_site_id' => $site, 'tab' => 'interments',
    ] + $query))->assertOk();

    $get(['interment_search' => 'santos, ped', 'interment_section_id' => $sectionA])
        ->assertInertia(fn (Assert $page) => $page->has('interments.data', 1)->where('interments.data.0.id', $pedro));
    $get(['interment_search' => 'LOT 1', 'interment_block_id' => $blockA])
        ->assertInertia(fn (Assert $page) => $page->has('interments.data', 1)->where('interments.data.0.id', $pedro));
    $get(['interment_search' => 'Apartment North · A-1'])
        ->assertInertia(fn (Assert $page) => $page->has('interments.data', 1)->where('interments.data.0.id', $maria));
    $get(['interment_section_id' => $sectionA, 'interment_block_id' => $blockB])
        ->assertInertia(fn (Assert $page) => $page->has('interments.data', 0));

    Schema::create('cemetery_map_locations', function (Blueprint $table) {
        $table->ulid('municipal_id');
        $table->ulid('cemetery_site_id');
        $table->string('kind');
        $table->ulid('plot_id')->nullable();
        $table->json('points');
    });
    try {
        DB::table('cemetery_map_locations')->insert([
            ['municipal_id' => $tenant, 'cemetery_site_id' => $site, 'kind' => 'plot', 'plot_id' => $apartment, 'points' => '[[121.85,13.31]]'],
            ['municipal_id' => $tenant, 'cemetery_site_id' => $site, 'kind' => 'section', 'plot_id' => null, 'points' => '[[121.85,13.31],[121.86,13.31],[121.86,13.32]]'],
        ]);

        $query = ['interment_section_id' => $sectionA, 'interment_unmapped_only' => 1];
        $get($query)->assertInertia(fn (Assert $page) => $page
            ->has('interments.data', 1)
            ->where('interments.data.0.id', $pedro)
            ->where('interment_filters.unmapped_only', true));
        DB::table('cemetery_map_locations')->where('plot_id', $apartment)->update(['points' => '[]']);
        $get($query)->assertInertia(fn (Assert $page) => $page->has('interments.data', 2));
    } finally {
        Schema::dropIfExists('cemetery_map_locations');
    }
});

it('paginates active interments independently from the plots tab', function () {
    $tenant = $this->gasan->id;
    $site = intermentSite($tenant, 'GASAN CENTRAL');
    $block = intermentBlock($tenant, intermentSection($tenant, $site, 'SECTION A'), 'GENERAL');
    $plot = intermentPlot($tenant, $site, $block, 'SHARED LOT', 'occupied', 'shared', 30);
    foreach (range(1, 26) as $number) {
        intermentRecord($tenant, intermentVerifiedDecedent($tenant, 'SANTOS', 'TEST '.$number), $plot, '2020-01-01');
    }

    $this->get(route('cemetery.admin.sites.workspace.page', [
        'municipality' => $this->gasan->slug, 'cemetery_site_id' => $site, 'tab' => 'interments',
        'interments_page' => 2, 'interment_search' => 'santos',
    ]))->assertOk()->assertInertia(fn (Assert $page) => $page
        ->has('interments.data', 1)
        ->where('interments.meta.total', 26)
        ->where('interments.meta.current_page', 2)
        ->where('plots.meta.current_page', 1)
        ->where('interments.links.prev', fn ($url) => str_contains($url, 'interment_search=santos') && str_contains($url, 'tab=interments')));
});

it('loads verified unassigned Decedents and available assignable Site Plots on create page', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $siblingSite = intermentSite($this->gasan->id, 'TIGUION CEMETERY');
    $section = intermentSection($this->gasan->id, $site, 'NEW ANNEX');
    $block = intermentBlock($this->gasan->id, $section, 'GENERAL');
    $siblingBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $siblingSite, 'OLD AREA'), 'GENERAL');
    $ready = intermentReadyDecedent($this->gasan->id, 'BRIEFS', 'BULMA');
    DB::table('cemetery_decedents')->where('id', $ready)->update(['middle_name' => 'SANTOS', 'suffix' => 'JR.']);
    $pendingDocuments = intermentVerifiedDecedent($this->gasan->id, 'BRIEFS', 'TRUNKS');
    $draft = intermentVerifiedDecedent($this->gasan->id, 'BRIEFS', 'DRAFT');
    DB::table('cemetery_decedents')->where('id', $draft)->update(['registration_status' => 'draft']);
    $alreadyInterred = intermentReadyDecedent($this->gasan->id, 'SON', 'GOTEN');
    $transferredOut = intermentReadyDecedent($this->gasan->id, 'SON', 'GOKU');
    $exhumed = intermentReadyDecedent($this->gasan->id, 'SON', 'GOHAN');
    $availablePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 701', 'available');
    intermentPlot($this->gasan->id, $site, $block, 'LOT 702', 'occupied');
    intermentPlot($this->gasan->id, $siblingSite, $siblingBlock, 'LOT 999', 'available');
    $usedPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 703', 'occupied');
    intermentRecord($this->gasan->id, $alreadyInterred, $usedPlot, '2026-06-20');
    intermentRecord($this->gasan->id, $transferredOut, $usedPlot, '2026-06-20', [
        'ended_at' => now(),
        'end_type' => 'transferred_out',
        'end_reason' => 'Transferred to another cemetery.',
    ]);
    intermentRecord($this->gasan->id, $exhumed, $usedPlot, '2026-06-20', [
        'ended_at' => now(),
        'end_type' => 'exhumed',
        'end_reason' => 'Exhumed by family request.',
    ]);

    $this->get(route('cemetery.admin.sites.interments.create.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'decedent_id' => $ready,
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Cemetery/Admin/Interments/Create/CreateSiteInterment')
            ->where('site.id', $site)
            ->where('preselected_decedent_id', $ready)
            ->has('decedents', 2)
            ->where('decedents.0.id', $ready)
            ->where('decedents.0.display_name', 'BRIEFS, BULMA SANTOS JR.')
            ->where('decedents.0.readiness_status', 'ready')
            ->where('decedents.0.document_complete', true)
            ->where('decedents.1.id', $pendingDocuments)
            ->where('decedents.1.readiness_status', 'pending_documents')
            ->where('decedents.1.document_complete', false)
            ->has('decedents.1.missing_documents', 2)
            ->has('sections', 1)
            ->where('section_id', $section)
            ->has('blocks', 1)
            ->where('blocks.0.id', $block)
            ->has('available_plots', 1)
            ->where('available_plots.0.id', $availablePlot));

    expect($pendingDocuments)->not->toBe($ready);
});

it('loads available interment plots only for the selected section in inventory order', function () {
    $municipalId = $this->gasan->id;
    $site = intermentSite($municipalId, 'GASAN CENTRAL');
    $sectionB = intermentSection($municipalId, $site, 'SECTION B');
    $sectionA = intermentSection($municipalId, $site, 'SECTION A');
    $otherSection = intermentBlock($municipalId, $sectionB, 'BLOCK 1');
    $blockTen = intermentBlock($municipalId, $sectionA, 'BLOCK 10');
    $blockTwo = intermentBlock($municipalId, $sectionA, 'BLOCK 2');
    $lastLot = intermentPlot($municipalId, $site, $otherSection, 'LOT 1', 'available');
    $otherSite = intermentSite($municipalId, 'TIGUION CEMETERY');
    $foreignSection = intermentSection($municipalId, $otherSite, 'SECTION A');
    $foreignBlock = intermentBlock($municipalId, $foreignSection, 'GENERAL');
    intermentPlot($municipalId, $otherSite, $foreignBlock, 'LOT 1', 'available');

    foreach ([10, 3, 2, 1] as $number) {
        $lots[$number] = intermentPlot($municipalId, $site, $blockTwo, "LOT $number", 'available');
    }

    $apartment = intermentPlot($municipalId, $site, $blockTen, 'APARTMENT 1', null, 'slotted', 2, 'apartment_niche');
    foreach ([10, 2] as $number) {
        $niches[$number] = intermentPlot($municipalId, $site, $blockTen, 'APARTMENT 1', 'available', type: 'apartment_niche');
        DB::table('cemetery_plots')->where('id', $niches[$number])->update([
            'parent_plot_id' => $apartment,
            'level' => 1,
            'row' => 'R1',
            'position' => "N$number",
        ]);
    }

    $params = [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
    ];
    $get = fn (array $query = []) => $this->get(route('cemetery.admin.sites.interments.create.page', $params + $query))->assertOk();

    $get()->assertInertia(fn (Assert $page) => $page
        ->has('sections', 2)
        ->where('sections.0.id', $sectionA)
        ->where('sections.1.id', $sectionB)
        ->where('section_id', null)
        ->has('blocks', 0)
        ->has('available_plots', 0));

    $orderedIds = [$lots[1], $lots[2], $lots[3], $lots[10], $niches[2], $niches[10]];
    $get(['section_id' => $sectionA])->assertInertia(function (Assert $page) use ($sectionA, $orderedIds): void {
        $page->where('section_id', $sectionA)->has('blocks', 2)->has('available_plots', count($orderedIds));

        foreach ($orderedIds as $index => $id) {
            $page->where("available_plots.$index.id", $id);
        }
    });

    $get(['section_id' => $sectionB])->assertInertia(fn (Assert $page) => $page
        ->where('section_id', $sectionB)
        ->has('blocks', 1)
        ->where('blocks.0.id', $otherSection)
        ->has('available_plots', 1)
        ->where('available_plots.0.id', $lastLot));

    $get(['section_id' => $foreignSection])->assertInertia(fn (Assert $page) => $page
        ->where('section_id', null)
        ->has('blocks', 0)
        ->has('available_plots', 0));
});

it('opens the interment form for one available plot in the current site', function () {
    $tenant = $this->gasan->id;
    $site = intermentSite($tenant, 'CENTRAL');
    $block = intermentBlock($tenant, intermentSection($tenant, $site, 'SECTION A'), 'GENERAL');
    $plot = intermentPlot($tenant, $site, $block, 'LOT 1', 'available');
    intermentPlot($tenant, $site, $block, 'LOT 2', 'available');
    $maintenance = intermentPlot($tenant, $site, $block, 'LOT 3', 'maintenance');
    $parent = intermentPlot($tenant, $site, $block, 'APARTMENT A', null, 'slotted', 2, 'apartment_niche');
    $sibling = intermentSite($tenant, 'ANNEX');
    $siblingBlock = intermentBlock($tenant, intermentSection($tenant, $sibling, 'SECTION A'), 'GENERAL');
    $siblingPlot = intermentPlot($tenant, $sibling, $siblingBlock, 'LOT 1', 'available');
    $params = ['municipality' => $this->gasan->slug, 'cemetery_site_id' => $site];
    $form = fn (string $plotId) => route('cemetery.admin.sites.interments.create.page', $params + ['plot_id' => $plotId]);

    $this->get($form($plot))->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('Cemetery/Admin/Interments/Create/CreateSiteInterment')
        ->where('target_plot.id', $plot)
        ->where('target_plot.block.section.name', 'SECTION A')
        ->has('sections', 0)
        ->has('available_plots', 0));

    foreach ([$maintenance, $parent] as $blockedPlot) {
        $this->get($form($blockedPlot))->assertRedirect(route('cemetery.admin.sites.plots.profile.page', $params + ['plot_id' => $blockedPlot]));
    }
    $this->get($form($siblingPlot))->assertNotFound();
});

it('starts another entry for the same shared plot only when space remains', function () {
    $tenant = $this->gasan->id;
    $site = intermentSite($tenant, 'CENTRAL');
    $block = intermentBlock($tenant, intermentSection($tenant, $site, 'SECTION A'), 'GENERAL');
    $plot = intermentPlot($tenant, $site, $block, 'LOT 1', 'available', 'shared', 2);
    $first = intermentReadyDecedent($tenant, 'SANTOS', 'JUAN');
    $second = intermentReadyDecedent($tenant, 'SANTOS', 'ANA');
    $params = ['municipality' => $this->gasan->slug, 'cemetery_site_id' => $site, 'plot_id' => $plot];
    $form = route('cemetery.admin.sites.interments.create.page', $params);
    $profile = route('cemetery.admin.sites.plots.profile.page', $params);

    $this->post(route('interments.store'), intermentPayload($site, $first, $plot, ['record_another' => true]))->assertRedirect($form);
    $this->get($form)->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('target_plot.id', $plot)
        ->where('target_plot.available_capacity', 1)
        ->has('decedents', 1)
        ->where('decedents.0.id', $second)
        ->where('preselected_decedent_id', null));

    $this->post(route('interments.store'), intermentPayload($site, $second, $plot, ['record_another' => true]))->assertRedirect($profile);
    $this->get($form)->assertRedirect($profile);
    $this->assertDatabaseCount('cemetery_interments', 2);
    $this->assertDatabaseHas('cemetery_interments', ['decedent_id' => $first, 'plot_id' => $plot]);
    $this->assertDatabaseHas('cemetery_interments', ['decedent_id' => $second, 'plot_id' => $plot]);
});

it('stores a Site-scoped interment without creating a Plot lease', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'JUAN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 737', 'available');

    $this->post(route('interments.store'), [
        'cemetery_site_id' => $site,
        'decedent_id' => $decedent,
        'plot_id' => $plot,
        'interment_date' => '2026-06-20',
        'type' => 'initial',
        'notes' => 'Burial clearance recorded.',
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ])->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'plot_id' => $plot,
    ]));

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->count())->toBe(1)
        ->and(DB::table('cemetery_service_requests')->where('request_type', 'interment')->count())->toBe(1)
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('occupied')
        ->and(DB::table('cemetery_plot_leases')->where('plot_id', $plot)->count())->toBe(0);
});

it('requires leaseholder consent when a different requester creates an interment', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'ROSA');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 738', 'available');

    DB::table('cemetery_plot_leases')->insert([
        'id' => (string) Str::ulid(),
        'municipal_id' => $this->gasan->id,
        'plot_id' => $plot,
        'leaseholder_name' => 'KAKAROT SHIPUDEN',
        'leaseholder_contact' => '09994587692',
        'leaseholder_relationship' => 'CHILD',
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $plot, [
        'requesting_party_name' => 'VEGETA PRINCE',
        'requesting_party_relationship' => 'REPRESENTATIVE',
    ]))->assertSessionHasErrors([
        'leaseholder_consent_confirmed',
        'leaseholder_consent_method',
        'leaseholder_consent_reference',
    ]);

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->count())->toBe(0)
        ->and(DB::table('cemetery_service_requests')->count())->toBe(0)
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('available');

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $plot, [
        'requesting_party_name' => 'VEGETA PRINCE',
        'requesting_party_relationship' => 'REPRESENTATIVE',
        'leaseholder_consent_confirmed' => true,
        'leaseholder_consent_method' => 'verbal_authorization',
        'leaseholder_consent_reference' => 'APPROVED BY PHONE CALL WITH ADMIN HEAD',
    ]))->assertRedirect();

    $serviceRequest = DB::table('cemetery_service_requests')->first();

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->count())->toBe(1)
        ->and($serviceRequest?->request_type)->toBe('interment')
        ->and($serviceRequest?->requesting_party_name)->toBe('VEGETA PRINCE')
        ->and((bool) $serviceRequest?->requester_is_leaseholder)->toBeFalse()
        ->and($serviceRequest?->leaseholder_name_snapshot)->toBe('KAKAROT SHIPUDEN')
        ->and((bool) $serviceRequest?->leaseholder_consent_confirmed)->toBeTrue()
        ->and($serviceRequest?->leaseholder_consent_method)->toBe('verbal_authorization')
        ->and($serviceRequest?->leaseholder_consent_reference)->toBe('APPROVED BY PHONE CALL WITH ADMIN HEAD');
});

it('records a historical burial from a source choice without a reference date or authorization', function () {
    $this->actingAs($user = intermentStaffUser());
    $site = intermentSite($this->gasan->id, 'CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'A'), 'GENERAL');
    $decedent = intermentVerifiedDecedent($this->gasan->id, 'SANTOS', 'PEDRO');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 1', 'available');
    $data = ['plot_id' => $plot, 'decedent_id' => $decedent];
    $this->post(route('interments.store'), $data)->assertSessionHasErrors(['interment_date', 'requesting_party_name']);
    $data['historical'] = true;
    $this->post(route('interments.store'), $data)->assertSessionHasErrors('historical_source');
    $this->app['session']->forget('errors');
    $this->post(route('interments.store'), $data + [
        'historical_source' => 'Handwritten cemetery register',
        'historical_requester' => ['name' => 'Maria Santos', 'relationship' => null],
    ])->assertSessionHasNoErrors();
    $stored = DB::table('cemetery_interments')->where('decedent_id', $decedent)->value('historical_requester');
    expect(json_decode($stored, true))->toBe(['name' => 'Maria Santos']);
    $this->assertDatabaseHas('cemetery_interments', [
        'decedent_id' => $decedent,
        'interment_date' => null,
        'historical_source' => 'Handwritten cemetery register',
        'historical_encoded_by' => $user->id,
    ]);
    $this->assertDatabaseCount('cemetery_service_requests', 0);
    $this->assertDatabaseHas('cemetery_plots', ['id' => $plot, 'status' => 'occupied']);
    DB::table('cemetery_interments')->where('decedent_id', $decedent)->delete();
});

it('requires pending-document authorization when a verified decedent has missing documents', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentVerifiedDecedent($this->gasan->id, 'SANTOS', 'MARIO');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 740', 'available');

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $plot))
        ->assertSessionHasErrors([
            'pending_document_reason',
            'pending_document_reference',
            'pending_document_confirmed',
        ]);

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->count())->toBe(0)
        ->and(DB::table('cemetery_interment_readiness_overrides')->where('decedent_id', $decedent)->count())->toBe(0)
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('available');
});

it('records and immediately consumes pending-document authorization during interment', function () {
    $user = intermentStaffUser();
    $this->actingAs($user);

    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentVerifiedDecedent($this->gasan->id, 'SANTOS', 'LUIGI');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 741', 'available');

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $plot, [
        'pending_document_reason' => 'Burial allowed by admin; documents to follow',
        'pending_document_reference' => 'Approved by admin head',
        'pending_document_confirmed' => true,
    ]))->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'plot_id' => $plot,
    ]));

    $interment = DB::table('cemetery_interments')->where('decedent_id', $decedent)->first();
    $authorization = DB::table('cemetery_interment_readiness_overrides')->where('decedent_id', $decedent)->first();

    expect($interment)->not->toBeNull()
        ->and($authorization)->not->toBeNull()
        ->and($authorization->reason)->toBe('Burial allowed by admin; documents to follow')
        ->and($authorization->evidence_reference)->toBe('APPROVED BY ADMIN HEAD')
        ->and($authorization->consumed_at)->not->toBeNull()
        ->and($authorization->created_by)->toBe($user->id)
        ->and($authorization->consumed_by)->toBe($user->id)
        ->and($authorization->consumed_by_interment_id)->toBe($interment->id);
});

it('rejects normal interment creation for Decedents with final cemetery outcomes', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'OUT');
    $oldPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 742', 'available');
    $newPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 743', 'available');

    intermentRecord($this->gasan->id, $decedent, $oldPlot, '2026-06-20', [
        'ended_at' => now(),
        'end_type' => 'transferred_out',
        'end_reason' => 'Transferred to another cemetery.',
    ]);

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $newPlot))
        ->assertSessionHasErrors(['decedent_id' => 'This decedent has a final cemetery outcome and cannot be assigned through normal interment creation.']);

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->count())->toBe(1)
        ->and(DB::table('cemetery_plots')->where('id', $newPlot)->value('status'))->toBe('available');
});

it('moves an active interment to another plot in the same Site and preserves the ended source history', function () {
    activity()->enableLogging();

    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'JUAN');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 737', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 738', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');

    Storage::fake('local');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'notes' => 'Moved after caretaker confirmation.',
        'authorization_evidence' => UploadedFile::fake()->image('authorization.jpg'),
    ]))->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'plot_id' => $destinationPlot,
    ]));

    $source = DB::table('cemetery_interments')->where('id', $sourceInterment)->first();
    $transfer = DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->first();

    expect($source->ended_at)->not->toBeNull()
        ->and($source->end_type)->toBe('moved')
        ->and($source->end_reason)->toBe('Family requested relocation.')
        ->and($transfer)->not->toBeNull()
        ->and($transfer->plot_id)->toBe($destinationPlot)
        ->and($transfer->type)->toBe('transfer')
        ->and($transfer->voided_at)->toBeNull()
        ->and(DB::table('cemetery_plots')->where('id', $sourcePlot)->value('status'))->toBe('available')
        ->and(DB::table('cemetery_plots')->where('id', $destinationPlot)->value('status'))->toBe('occupied')
        ->and(DB::table('cemetery_service_requests')->where('requestable_id', $transfer->id)->where('request_type', 'plot_move')->count())->toBe(1)
        ->and(DB::table('media')->where('collection_name', 'authorization_evidence')->count())->toBe(1)
        ->and(DB::table('activity_log')->where('event', 'interment_moved')->exists())->toBeTrue();

    $this->get(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'plot_id' => $sourcePlot,
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('plot.id', $sourcePlot)
            ->has('plot.current_interments', 0)
            ->has('plot.interment_history', 1)
            ->where('plot.interment_history.0.decedent_name', 'SANTOS, JUAN')
            ->where('plot.interment_history.0.status_label', 'Moved out')
            ->where('plot.interment_history.0.destination_plot_label', 'LOT 738')
            ->where('plot.interment_history.0.end_reason', 'Family requested relocation.')
            ->where('plot.interment_history.0.end_notes', 'Moved after caretaker confirmation.'));
});

it('moves an active interment to another Cemetery Site in the same municipality', function () {
    $sourceSite = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $destinationSite = intermentSite($this->gasan->id, 'TIGUION CEMETERY');
    $sourceBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $sourceSite, 'NEW ANNEX'), 'GENERAL');
    $destinationBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $destinationSite, 'SECTION A'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'REYES', 'ANA');
    $sourcePlot = intermentPlot($this->gasan->id, $sourceSite, $sourceBlock, 'LOT 1', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $destinationSite, $destinationBlock, 'LOT 9', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($destinationSite, $destinationPlot, [
        'reason' => 'Moved to another municipal cemetery site.',
    ]))->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $destinationSite,
        'plot_id' => $destinationPlot,
    ]));

    expect(DB::table('cemetery_interments')->where('decedent_id', $decedent)->whereNull('ended_at')->whereNull('voided_at')->value('plot_id'))
        ->toBe($destinationPlot);
});

it('requires destination leaseholder consent when a different requester moves an interment', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOKU');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 737', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 738', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');
    intermentLease($this->gasan->id, $destinationPlot, 'KAKAROT SHIPUDEN');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'requesting_party_name' => 'VEGETA PRINCE',
        'requesting_party_relationship' => 'REPRESENTATIVE',
    ]))->assertSessionHasErrors([
        'leaseholder_consent_confirmed',
        'leaseholder_consent_method',
        'leaseholder_consent_reference',
    ]);

    expect(DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->count())->toBe(0)
        ->and(DB::table('cemetery_interments')->where('id', $sourceInterment)->value('ended_at'))->toBeNull()
        ->and(DB::table('cemetery_service_requests')->count())->toBe(0);

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'requesting_party_name' => 'VEGETA PRINCE',
        'requesting_party_relationship' => 'REPRESENTATIVE',
        'leaseholder_consent_confirmed' => true,
        'leaseholder_consent_method' => 'verbal_authorization',
        'leaseholder_consent_reference' => 'APPROVED BY PHONE CALL WITH ADMIN HEAD',
    ]))->assertRedirect();

    $transfer = DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->first();
    $serviceRequest = DB::table('cemetery_service_requests')->where('requestable_id', $transfer->id)->first();

    expect($serviceRequest?->request_type)->toBe('plot_move')
        ->and($serviceRequest?->leaseholder_name_snapshot)->toBe('KAKAROT SHIPUDEN')
        ->and((bool) $serviceRequest?->requester_is_leaseholder)->toBeFalse()
        ->and((bool) $serviceRequest?->leaseholder_consent_confirmed)->toBeTrue()
        ->and($serviceRequest?->leaseholder_consent_method)->toBe('verbal_authorization')
        ->and($serviceRequest?->leaseholder_consent_reference)->toBe('APPROVED BY PHONE CALL WITH ADMIN HEAD');
});

it('falls back to source leaseholder consent when destination has no active lease', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOHAN');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 801', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 802', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');
    intermentLease($this->gasan->id, $sourcePlot, 'CHI CHI SON');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot))
        ->assertSessionHasErrors([
            'leaseholder_consent_confirmed',
            'leaseholder_consent_method',
            'leaseholder_consent_reference',
        ]);

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'requester_is_leaseholder' => true,
    ]))->assertRedirect();

    $transfer = DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->first();
    $serviceRequest = DB::table('cemetery_service_requests')->where('requestable_id', $transfer->id)->first();

    expect($serviceRequest?->leaseholder_name_snapshot)->toBe('CHI CHI SON')
        ->and((bool) $serviceRequest?->requester_is_leaseholder)->toBeTrue()
        ->and($serviceRequest?->leaseholder_consent_method)->toBe('leaseholder_present');
});

it('rejects invalid interment move destinations and inactive source rows', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'BRIEFS', 'BULMA');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 1', 'occupied');
    $fullSharedPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 2', 'occupied', 'shared', 1);
    $maintenancePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 3', 'maintenance');
    $slottedPlot = intermentPlot($this->gasan->id, $site, $block, 'APARTMENT A', null, 'slotted', 10, 'apartment_niche');
    $boacSite = intermentSite($this->boac->id, 'BOAC CENTRAL');
    $boacBlock = intermentBlock($this->boac->id, intermentSection($this->boac->id, $boacSite, 'SECTION A'), 'GENERAL');
    $boacPlot = intermentPlot($this->boac->id, $boacSite, $boacBlock, 'LOT 1', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');
    intermentRecord($this->gasan->id, intermentReadyDecedent($this->gasan->id, 'BRIEFS', 'TRUNKS'), $fullSharedPlot, '2026-06-21');

    $payload = [
        'destination_cemetery_site_id' => $site,
        'movement_date' => '2026-06-25',
        'reason' => 'Invalid move test.',
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ];

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), $payload + [
        'destination_plot_id' => $sourcePlot,
    ])->assertSessionHasErrors('destination_plot_id');

    session()->flush();

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), $payload + [
        'destination_plot_id' => $fullSharedPlot,
    ])->assertSessionHasErrors('destination_plot_id');

    session()->flush();

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), $payload + [
        'destination_plot_id' => $maintenancePlot,
    ])->assertSessionHasErrors('destination_plot_id');

    session()->flush();

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), $payload + [
        'destination_plot_id' => $slottedPlot,
    ])->assertSessionHasErrors('destination_plot_id');

    session()->flush();

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($boacSite, $boacPlot, [
        'reason' => 'Cross tenant attempt.',
    ]))->assertSessionHasErrors('destination_cemetery_site_id');

    DB::table('cemetery_interments')->where('id', $sourceInterment)->update(['ended_at' => now()]);
    session()->flush();

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), $payload + [
        'destination_plot_id' => intermentPlot($this->gasan->id, $site, $block, 'LOT 4', 'available'),
    ])->assertSessionHasErrors('interment');
});

it('reverses a mistaken moved interment and restores the previous plot', function () {
    activity()->enableLogging();

    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOKU');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 1', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 2', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'reason' => 'Wrong plot selected.',
    ]))->assertRedirect();

    $transfer = DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->first();

    $this->patch(route('interments.reverse-move', ['interment_id' => $transfer->id]), [
        'reason' => 'Encoder selected the wrong destination plot.',
    ])->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
        'municipality' => $this->gasan->slug,
        'cemetery_site_id' => $site,
        'plot_id' => $sourcePlot,
    ]));

    expect(DB::table('cemetery_interments')->where('id', $transfer->id)->value('voided_at'))->not->toBeNull()
        ->and(DB::table('cemetery_interments')->where('id', $sourceInterment)->value('ended_at'))->toBeNull()
        ->and(DB::table('cemetery_interments')->where('id', $sourceInterment)->value('end_type'))->toBeNull()
        ->and(DB::table('cemetery_plots')->where('id', $sourcePlot)->value('status'))->toBe('occupied')
        ->and(DB::table('cemetery_plots')->where('id', $destinationPlot)->value('status'))->toBe('available')
        ->and(DB::table('activity_log')->where('event', 'interment_move_reversed')->exists())->toBeTrue();
});

it('rejects move reversal when the previous plot can no longer accept the restored interment', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOHAN');
    $sourcePlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 1', 'occupied');
    $destinationPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 2', 'available');
    $sourceInterment = intermentRecord($this->gasan->id, $decedent, $sourcePlot, '2026-06-20');

    $this->post(route('interments.move', ['interment_id' => $sourceInterment]), movePayload($site, $destinationPlot, [
        'reason' => 'Move before conflict.',
    ]))->assertRedirect();

    $transfer = DB::table('cemetery_interments')->where('previous_interment_id', $sourceInterment)->first();
    intermentRecord($this->gasan->id, intermentReadyDecedent($this->gasan->id, 'SON', 'GOTEN'), $sourcePlot, '2026-06-26');
    DB::table('cemetery_plots')->where('id', $sourcePlot)->update(['status' => 'occupied']);

    $this->patch(route('interments.reverse-move', ['interment_id' => $transfer->id]), [
        'reason' => 'Try to reverse after source plot reuse.',
    ])->assertSessionHasErrors('interment');

    expect(DB::table('cemetery_interments')->where('id', $transfer->id)->value('voided_at'))->toBeNull()
        ->and(DB::table('cemetery_interments')->where('id', $sourceInterment)->value('ended_at'))->not->toBeNull();
});

it('exhumes an active interment and frees a single plot while preserving history', function () {
    activity()->enableLogging();
    Storage::fake('local');

    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'DELACRUZ', 'PEDRO');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 40', 'occupied');
    $interment = intermentRecord($this->gasan->id, $decedent, $plot, '2026-06-20');
    intermentLease($this->gasan->id, $plot, 'MARIA SANTOS');

    $this->from(route('cemetery.admin.decedents.profile.page', [
        'municipality' => $this->gasan->slug,
        'decedent_id' => $decedent,
    ]))->post(route('interments.close', ['interment_id' => $interment]), closePayload([
        '_method' => 'patch',
        'end_type' => 'exhumed',
        'ended_date' => '2026-06-30',
        'reason' => 'Court-authorized exhumation.',
        'permit_reference' => 'EXH-2026-001',
        'notes' => 'Witnessed by cemetery caretaker.',
        'requester_is_leaseholder' => false,
        'leaseholder_consent_confirmed' => true,
        'leaseholder_consent_method' => 'written_authorization',
        'leaseholder_consent_reference' => 'SIGNED EXHUMATION LETTER',
        'authorization_evidence' => UploadedFile::fake()->image('exhumation-authorization.jpg'),
    ]))->assertRedirect(route('cemetery.admin.decedents.profile.page', [
        'municipality' => $this->gasan->slug,
        'decedent_id' => $decedent,
    ]));

    $closed = DB::table('cemetery_interments')->where('id', $interment)->first();

    expect($closed->ended_at)->not->toBeNull()
        ->and($closed->end_type)->toBe('exhumed')
        ->and($closed->end_reason)->toBe('Court-authorized exhumation.')
        ->and($closed->permit_reference)->toBe('EXH-2026-001')
        ->and(DB::table('cemetery_interments')->where('decedent_id', $decedent)->whereNull('ended_at')->whereNull('voided_at')->exists())->toBeFalse()
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('available')
        ->and(DB::table('activity_log')->where('event', 'interment_closed')->exists())->toBeTrue()
        ->and(DB::table('cemetery_service_requests')->where('requestable_id', $interment)->where('request_type', 'exhumation')->count())->toBe(1)
        ->and(DB::table('media')->where('collection_name', 'authorization_evidence')->count())->toBe(1);

    $profile = (new DecedentDetailsResource((new GetDecedentProfileAction)->execute($decedent, $this->gasan->id)))->resolve();

    expect($profile['interment'])->toBeNull()
        ->and($profile['interment_history'][0]['lifecycle_status'])->toBe('exhumed')
        ->and($profile['interment_history'][0]['permit_reference'])->toBe('EXH-2026-001');

    $closure = DB::table('cemetery_service_requests')->where('requestable_id', $interment)->sole();
    DB::table('cemetery_service_requests')->insert([
        ...(array) $closure,
        'id' => (string) Str::ulid(),
        'request_type' => 'interment',
        'requesting_party_name' => 'ORIGINAL BURIAL REQUESTER',
        'created_at' => now()->addSecond(),
    ]);

    $details = route('cemetery.admin.interments.authorization.show', [$this->gasan->slug, $interment]);
    $evidence = route('cemetery.admin.interments.authorization.evidence', [$this->gasan->slug, $interment]);
    $this->getJson($details)->assertOk()
        ->assertJsonPath('data.request_type', 'Exhumation')
        ->assertJsonPath('data.requester_name', 'MARIA SANTOS')
        ->assertJsonPath('data.requester_relationship', 'CHILD')
        ->assertJsonPath('data.consent_method', 'Written Authorization')
        ->assertJsonPath('data.consent_confirmed', true)
        ->assertJsonPath('data.consent_reference', 'SIGNED EXHUMATION LETTER')
        ->assertJsonPath('data.evidence.url', $evidence);
    $this->get($evidence)->assertOk()
        ->assertHeader('Content-Type', 'image/jpeg')
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeaderMissing('Content-Disposition');
    $this->get($evidence.'?download=1')->assertOk()
        ->assertDownload(DB::table('media')->where('collection_name', 'authorization_evidence')->value('file_name'));

    app()->instance('municipal_id', $this->boac->id);
    $this->getJson(route('cemetery.admin.interments.authorization.show', [$this->boac->slug, $interment]))->assertNotFound();
    $this->get(route('cemetery.admin.interments.authorization.evidence', [$this->boac->slug, $interment]))->assertNotFound();
});

it('transfers an interment out and keeps a shared plot occupied when others remain', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'FAMILY LOTS'), 'GENERAL');
    $firstDecedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'ANA');
    $secondDecedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'BEN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'FAMILY LOT 1', 'occupied', 'shared', 2);
    $firstInterment = intermentRecord($this->gasan->id, $firstDecedent, $plot, '2026-06-20');
    intermentRecord($this->gasan->id, $secondDecedent, $plot, '2026-06-21');

    $this->patch(route('interments.close', ['interment_id' => $firstInterment]), closePayload([
        'end_type' => 'transferred_out',
        'ended_date' => '2026-06-30',
        'reason' => 'Family transfer outside municipality.',
        'transfer_destination' => 'BOAC MUNICIPAL CEMETERY',
        'permit_reference' => 'TO-2026-001',
    ]))->assertRedirect();

    $closed = DB::table('cemetery_interments')->where('id', $firstInterment)->first();

    expect($closed->end_type)->toBe('transferred_out')
        ->and($closed->transfer_destination)->toBe('BOAC MUNICIPAL CEMETERY')
        ->and($closed->permit_reference)->toBe('TO-2026-001')
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('occupied')
        ->and(DB::table('cemetery_interments')->where('plot_id', $plot)->whereNull('ended_at')->whereNull('voided_at')->count())->toBe(1)
        ->and(DB::table('cemetery_service_requests')->where('requestable_id', $firstInterment)->where('request_type', 'transfer_out')->count())->toBe(1);

    $this->getJson(route('cemetery.admin.interments.authorization.show', [$this->gasan->slug, $firstInterment]))
        ->assertOk()
        ->assertJsonPath('data.request_type', 'Transfer Out')
        ->assertJsonPath('data.consent_method', 'Not Applicable')
        ->assertJsonPath('data.consent_confirmed', null)
        ->assertJsonPath('data.evidence', null);
    $this->get(route('cemetery.admin.interments.authorization.evidence', [$this->gasan->slug, $firstInterment]))->assertNotFound();
});

it('requires document viewing permission for closure authorization and evidence', function () {
    $this->withMiddleware();
    $this->withoutMiddleware([SetMunicipalityContext::class, AdminGuardMiddleware::class, HandleInertiaRequests::class]);
    $permissions = require database_path('migrations/2025_12_16_160234_create_permission_tables.php');
    $permissions->up();

    try {
        $staff = intermentStaffUser();
        $staff->givePermissionTo(Permission::findOrCreate('cemetery.access', 'web'));
        $this->actingAs($staff);

        $params = [$this->gasan->slug, (string) Str::ulid()];
        $this->getJson(route('cemetery.admin.interments.authorization.show', $params))->assertForbidden();
        $this->getJson(route('cemetery.admin.interments.authorization.evidence', $params))->assertForbidden();

        $staff->givePermissionTo(Permission::findOrCreate('cemetery.decedents.documents.view', 'web'));
        $this->getJson(route('cemetery.admin.interments.authorization.show', $params))->assertNotFound();
        $this->getJson(route('cemetery.admin.interments.authorization.evidence', $params))->assertNotFound();
    } finally {
        $permissions->down();
    }
});

it('shows no authorization for a historical closure without a request', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'OLD AREA'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'ANA');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 41', 'available');
    $legacy = intermentRecord($this->gasan->id, $decedent, $plot, '2026-06-20', [
        'ended_at' => '2026-06-30',
        'end_type' => 'exhumed',
    ]);
    $this->getJson(route('cemetery.admin.interments.authorization.show', [$this->gasan->slug, $legacy]))
        ->assertOk()
        ->assertExactJson(['data' => null]);
    $this->get(route('cemetery.admin.interments.authorization.evidence', [$this->gasan->slug, $legacy]))->assertNotFound();

    DB::table('cemetery_interments')->where('id', $legacy)->update(['end_type' => 'moved']);
    $this->getJson(route('cemetery.admin.interments.authorization.show', [$this->gasan->slug, $legacy]))->assertNotFound();
});

it('requires active leaseholder consent when a different requester closes an interment', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOHAN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 41', 'occupied');
    $interment = intermentRecord($this->gasan->id, $decedent, $plot, '2026-06-20');
    intermentLease($this->gasan->id, $plot, 'CHI CHI');

    $this->patch(route('interments.close', ['interment_id' => $interment]), closePayload([
        'requesting_party_name' => 'GOKU SON',
        'requesting_party_relationship' => 'SPOUSE',
        'requester_is_leaseholder' => false,
    ]))->assertSessionHasErrors([
        'leaseholder_consent_confirmed',
        'leaseholder_consent_method',
        'leaseholder_consent_reference',
    ]);

    expect(DB::table('cemetery_interments')->where('id', $interment)->value('ended_at'))->toBeNull()
        ->and(DB::table('cemetery_service_requests')->count())->toBe(0);

    session()->flush();

    $this->patch(route('interments.close', ['interment_id' => $interment]), closePayload([
        'requesting_party_name' => 'CHI CHI',
        'requesting_party_relationship' => 'LEASEHOLDER',
        'requester_is_leaseholder' => true,
    ]))->assertRedirect();

    $serviceRequest = DB::table('cemetery_service_requests')->where('requestable_id', $interment)->first();

    expect($serviceRequest?->request_type)->toBe('exhumation')
        ->and((bool) $serviceRequest?->requester_is_leaseholder)->toBeTrue()
        ->and($serviceRequest?->leaseholder_consent_method)->toBe('leaseholder_present');
});

it('rejects invalid interment close requests', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'BRIEFS', 'VEGETA');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 90', 'occupied');
    $interment = intermentRecord($this->gasan->id, $decedent, $plot, '2026-06-20');

    $this->patch(route('interments.close', ['interment_id' => $interment]), closePayload([
        'end_type' => 'transferred_out',
        'ended_date' => '2026-06-30',
        'reason' => 'Missing destination.',
    ]))->assertSessionHasErrors('transfer_destination');

    session()->flush();

    $this->patch(route('interments.close', ['interment_id' => $interment]), closePayload([
        'end_type' => 'moved',
        'ended_date' => '2026-06-30',
        'reason' => 'Wrong flow.',
    ]))->assertSessionHasErrors('end_type');

    DB::table('cemetery_interments')->where('id', $interment)->update([
        'ended_at' => now(),
        'end_type' => 'exhumed',
    ]);
    session()->flush();

    $this->patch(route('interments.close', ['interment_id' => $interment]), closePayload([
        'end_type' => 'exhumed',
        'ended_date' => '2026-06-30',
        'reason' => 'Try again.',
    ]))->assertSessionHasErrors('interment');
});

it('allows closing an interment on the recorded burial date but rejects earlier or future dates', function (string $endType) {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'FAMILY LOTS'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'ANA');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 91', 'occupied');
    $burialDate = today()->subDays(5);
    $interment = intermentRecord($this->gasan->id, $decedent, $plot, $burialDate->toDateString());
    $url = route('interments.close', ['interment_id' => $interment]);
    $payload = closePayload([
        'end_type' => $endType,
        'transfer_destination' => $endType === 'transferred_out' ? 'BOAC MUNICIPAL CEMETERY' : null,
    ]);

    foreach ([$burialDate->copy()->subDay(), today()->addDay()] as $invalidDate) {
        $this->patch($url, [...$payload, 'ended_date' => $invalidDate->toDateString()])->assertSessionHasErrors('ended_date');

        expect(DB::table('cemetery_interments')->where('id', $interment)->value('ended_at'))->toBeNull()
            ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('occupied')
            ->and(DB::table('cemetery_service_requests')->where('requestable_id', $interment)->count())->toBe(0);

        session()->flush();
    }

    $this->patch($url, [...$payload, 'ended_date' => $burialDate->toDateString()])->assertSessionHasNoErrors();
    $closed = DB::table('cemetery_interments')->where('id', $interment)->first();

    expect($closed->ended_at)->toBe($burialDate->toDateTimeString())
        ->and($closed->end_type)->toBe($endType)
        ->and(DB::table('cemetery_service_requests')->where('requestable_id', $interment)->count())->toBe(1);
})->with(['exhumed', 'transferred_out']);

it('allows the same decedent to be recorded in the correct plot after voiding a mistake', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $wrongDecedent = intermentReadyDecedent($this->gasan->id, 'SON', 'GOTEN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 800', 'occupied');
    $correctPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 801', 'available');
    $interment = intermentRecord($this->gasan->id, $wrongDecedent, $plot, '2026-06-20');

    $this->from(route('cemetery.admin.decedents.profile.page', [
        'municipality' => $this->gasan->slug,
        'decedent_id' => $wrongDecedent,
    ]))->patch(route('interments.void', ['interment_id' => $interment]), [
        'reason' => 'Wrong Decedent was selected during encoding.',
    ])->assertRedirect(route('cemetery.admin.decedents.profile.page', [
        'municipality' => $this->gasan->slug,
        'decedent_id' => $wrongDecedent,
    ]));

    $voided = DB::table('cemetery_interments')->where('id', $interment)->first();

    expect($voided->voided_at)->not->toBeNull()
        ->and($voided->void_reason)->toBe('Wrong Decedent was selected during encoding.')
        ->and(DB::table('cemetery_interments')->where('decedent_id', $wrongDecedent)->whereNull('ended_at')->whereNull('voided_at')->exists())->toBeFalse()
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('available');

    $profile = (new DecedentDetailsResource((new GetDecedentProfileAction)->execute($wrongDecedent, $this->gasan->id)))->resolve();

    expect($profile['interment'])->toBeNull()
        ->and($profile['interment_history'][0]['lifecycle_status'])->toBe('voided')
        ->and($profile['interment_history'][0]['void_reason'])->toBe('Wrong Decedent was selected during encoding.');

    $this->post(route('interments.store'), intermentPayload($site, $wrongDecedent, $correctPlot))
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('cemetery.admin.sites.plots.profile.page', [
            'municipality' => $this->gasan->slug,
            'cemetery_site_id' => $site,
            'plot_id' => $correctPlot,
        ]));

    $this->assertDatabaseHas('cemetery_interments', [
        'decedent_id' => $wrongDecedent,
        'plot_id' => $correctPlot,
        'ended_at' => null,
        'voided_at' => null,
        'deleted_at' => null,
    ]);
    $this->assertDatabaseHas('cemetery_interments', ['id' => $interment, 'voided_at' => $voided->voided_at, 'deleted_at' => null]);

    $this->post(route('interments.store'), intermentPayload($site, $wrongDecedent, $plot))
        ->assertSessionHasErrors(['decedent_id' => 'This decedent already has an active interment record.']);
    $this->assertDatabaseCount('cemetery_interments', 2);
});

it('rejects voiding ended voided or cross tenant interments', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $endedDecedent = intermentReadyDecedent($this->gasan->id, 'ENDED', 'ONE');
    $voidedDecedent = intermentReadyDecedent($this->gasan->id, 'VOIDED', 'ONE');
    $endedPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 801', 'available');
    $voidedPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 802', 'available');
    $endedInterment = intermentRecord($this->gasan->id, $endedDecedent, $endedPlot, '2026-06-20', [
        'ended_at' => now(),
        'end_type' => 'exhumed',
        'end_reason' => 'Already ended.',
    ]);
    $voidedInterment = intermentRecord($this->gasan->id, $voidedDecedent, $voidedPlot, '2026-06-21', [
        'voided_at' => now(),
        'void_reason' => 'Already voided.',
    ]);

    $boacSite = intermentSite($this->boac->id, 'BOAC CEMETERY');
    $boacBlock = intermentBlock($this->boac->id, intermentSection($this->boac->id, $boacSite, 'SECTION A'), 'GENERAL');
    $boacDecedent = intermentReadyDecedent($this->boac->id, 'BOAC', 'PEDRO');
    $boacPlot = intermentPlot($this->boac->id, $boacSite, $boacBlock, 'BOAC LOT 1', 'occupied');
    $crossTenantInterment = intermentRecord($this->boac->id, $boacDecedent, $boacPlot, '2026-06-22');

    $this->patch(route('interments.void', ['interment_id' => $endedInterment]), [
        'reason' => 'Attempt to void ended row.',
    ])->assertSessionHasErrors('interment');

    session()->flush();

    $this->patch(route('interments.void', ['interment_id' => $voidedInterment]), [
        'reason' => 'Attempt to void already voided row.',
    ])->assertSessionHasErrors('interment');

    session()->flush();

    $this->patch(route('interments.void', ['interment_id' => $crossTenantInterment]), [
        'reason' => 'Cross tenant attempt.',
    ])->assertNotFound();
});

it('includes the full plot hierarchy and profile link in the Decedent profile payload', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $section = intermentSection($this->gasan->id, $site, 'NEW ANNEX');
    $block = intermentBlock($this->gasan->id, $section, 'GENERAL');
    $decedentId = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'JUAN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 737', 'occupied');

    intermentRecord($this->gasan->id, $decedentId, $plot, '2026-06-20');

    $decedent = (new GetDecedentProfileAction)->execute($decedentId, $this->gasan->id);
    $payload = (new DecedentDetailsResource($decedent))->resolve();

    expect($payload['interment']['plot']['slot_label'])->toBe('LOT 737')
        ->and($payload['interment']['plot']['cemetery_site']['id'])->toBe($site)
        ->and($payload['interment']['plot']['cemetery_site']['name'])->toBe('GASAN CENTRAL')
        ->and($payload['interment']['plot']['section']['id'])->toBe($section)
        ->and($payload['interment']['plot']['section']['name'])->toBe('NEW ANNEX')
        ->and($payload['interment']['plot']['block']['id'])->toBe($block)
        ->and($payload['interment']['plot']['block']['name'])->toBe('GENERAL')
        ->and($payload['interment']['plot']['profile_url'])->toBe(route('cemetery.admin.sites.plots.profile.page', [
            'municipality' => $this->gasan->slug,
            'cemetery_site_id' => $site,
            'plot_id' => $plot,
        ]));
});

it('returns a Decedent cemetery history timeline with active ended and voided rows', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $section = intermentSection($this->gasan->id, $site, 'NEW ANNEX');
    $block = intermentBlock($this->gasan->id, $section, 'GENERAL');
    $decedentId = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'JUAN');
    $originalPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 737', 'available');
    $currentPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 738', 'available');
    $mistakenPlot = intermentPlot($this->gasan->id, $site, $block, 'LOT 739', 'available');

    $originalInterment = intermentRecord($this->gasan->id, $decedentId, $originalPlot, '2026-06-01');
    DB::table('cemetery_interments')->where('id', $originalInterment)->update([
        'ended_at' => now(),
        'end_reason' => 'Family requested relocation.',
        'end_notes' => 'Moved after caretaker confirmation.',
    ]);

    DB::table('cemetery_interments')->insert([
        'id' => $currentInterment = (string) Str::ulid(),
        'municipal_id' => $this->gasan->id,
        'decedent_id' => $decedentId,
        'plot_id' => $currentPlot,
        'previous_interment_id' => $originalInterment,
        'interment_date' => '2026-06-15',
        'type' => 'transfer',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    DB::table('cemetery_interments')->insert([
        'id' => (string) Str::ulid(),
        'municipal_id' => $this->gasan->id,
        'decedent_id' => $decedentId,
        'plot_id' => $mistakenPlot,
        'previous_interment_id' => $currentInterment,
        'interment_date' => '2026-06-20',
        'type' => 'transfer',
        'voided_at' => now(),
        'void_reason' => 'Wrong destination plot selected.',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $decedent = (new GetDecedentProfileAction)->execute($decedentId, $this->gasan->id);
    $payload = (new DecedentDetailsResource($decedent))->resolve();

    expect($payload['interment_history'])->toHaveCount(3)
        ->and($payload['interment_history'][0]['lifecycle_status'])->toBe('active')
        ->and($payload['interment_history'][0]['plot']['slot_label'])->toBe('LOT 738')
        ->and($payload['interment_history'][0]['plot']['section']['name'])->toBe('NEW ANNEX')
        ->and($payload['interment_history'][1]['lifecycle_status'])->toBe('voided')
        ->and($payload['interment_history'][1]['plot']['slot_label'])->toBe('LOT 739')
        ->and($payload['interment_history'][1]['void_reason'])->toBe('Wrong destination plot selected.')
        ->and($payload['interment_history'][2]['lifecycle_status'])->toBe('ended')
        ->and($payload['interment_history'][2]['plot']['slot_label'])->toBe('LOT 737')
        ->and($payload['interment_history'][2]['destination_plot_label'])->toBe('LOT 738')
        ->and($payload['interment_history'][2]['end_reason'])->toBe('Family requested relocation.');
});

it('allows shared plots to receive interments until capacity is reached', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $firstDecedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'ANA');
    $secondDecedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'BEN');
    $thirdDecedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'CARLO');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 800', 'available', 'shared', 2);

    $this->post(route('interments.store'), intermentPayload($site, $firstDecedent, $plot))->assertRedirect();

    $this->post(route('interments.store'), intermentPayload($site, $secondDecedent, $plot))->assertRedirect();

    $this->post(route('interments.store'), intermentPayload($site, $thirdDecedent, $plot))->assertSessionHasErrors('plot_id');

    expect(DB::table('cemetery_interments')->where('plot_id', $plot)->count())->toBe(2)
        ->and(DB::table('cemetery_plot_leases')->where('plot_id', $plot)->count())->toBe(0)
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('occupied');
});

it('rejects a second active interment for single plots', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $firstDecedent = intermentReadyDecedent($this->gasan->id, 'REYES', 'ANA');
    $secondDecedent = intermentReadyDecedent($this->gasan->id, 'REYES', 'BEN');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 801', 'available');

    $this->post(route('interments.store'), intermentPayload($site, $firstDecedent, $plot))->assertRedirect();

    $this->post(route('interments.store'), intermentPayload($site, $secondDecedent, $plot))->assertSessionHasErrors('plot_id');

    expect(DB::table('cemetery_interments')->where('plot_id', $plot)->count())->toBe(1);
});

it('rejects direct interment into slotted apartment parent rows', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'APARTMENT AREA'), 'BUILDING A');
    $decedent = intermentReadyDecedent($this->gasan->id, 'CRUZ', 'MARIA');
    $parentPlot = intermentPlot($this->gasan->id, $site, $block, 'APARTMENT A', null, 'slotted', 10, 'apartment_niche');

    $this->post(route('interments.store'), intermentPayload($site, $decedent, $parentPlot))->assertSessionHasErrors('plot_id');

    expect(DB::table('cemetery_interments')->where('plot_id', $parentPlot)->count())->toBe(0);
});

it('rejects leaseholder fields on interment creation', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $block = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $site, 'NEW ANNEX'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'PEDRO');
    $plot = intermentPlot($this->gasan->id, $site, $block, 'LOT 738', 'available');

    $this->post(route('interments.store'), [
        'cemetery_site_id' => $site,
        'decedent_id' => $decedent,
        'plot_id' => $plot,
        'interment_date' => '2026-06-20',
        'type' => 'initial',
        'requesting_party_name' => 'JUAN DELA CRUZ',
        'requesting_party_relationship' => 'REPRESENTATIVE',
        'leaseholder_name' => 'Juan Dela Cruz',
        'amount_paid' => '500.00',
    ])->assertSessionHasErrors(['leaseholder_name', 'amount_paid']);

    expect(DB::table('cemetery_interments')->count())->toBe(0)
        ->and(DB::table('cemetery_plot_leases')->count())->toBe(0)
        ->and(DB::table('cemetery_plots')->where('id', $plot)->value('status'))->toBe('available');
});

it('rejects a forged sibling Site Plot during Site-scoped interment creation', function () {
    $site = intermentSite($this->gasan->id, 'GASAN CENTRAL');
    $siblingSite = intermentSite($this->gasan->id, 'TIGUION CEMETERY');
    $siblingBlock = intermentBlock($this->gasan->id, intermentSection($this->gasan->id, $siblingSite, 'OLD AREA'), 'GENERAL');
    $decedent = intermentReadyDecedent($this->gasan->id, 'SANTOS', 'MARIA');
    $siblingPlot = intermentPlot($this->gasan->id, $siblingSite, $siblingBlock, 'LOT 999', 'available');

    $this->post(route('interments.store'), [
        'cemetery_site_id' => $site,
        'decedent_id' => $decedent,
        'plot_id' => $siblingPlot,
        'interment_date' => '2026-06-20',
        'type' => 'initial',
        'notes' => null,
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ])->assertSessionHasErrors('plot_id');

    expect(DB::table('cemetery_interments')->count())->toBe(0)
        ->and(DB::table('cemetery_plots')->where('id', $siblingPlot)->value('status'))->toBe('available');
});

function intermentMunicipality(string $psgcMunicipalityId, string $name, string $slug, string $code, string $zipCode): Municipality
{
    return Municipality::query()->create([
        'id' => (string) Str::ulid(),
        'psgc_municipal_id' => $psgcMunicipalityId,
        'name' => $name,
        'slug' => $slug,
        'municipal_code' => $code,
        'is_active' => true,
        'zip_code' => $zipCode,
    ]);
}

function intermentSite(string $municipalId, string $name, string $status = 'active'): string
{
    DB::table('cemetery_sites')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'name' => $name,
        'status' => $status,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentSection(string $municipalId, string $siteId, string $name): string
{
    DB::table('cemetery_sections')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'cemetery_site_id' => $siteId,
        'name' => $name,
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentBlock(string $municipalId, string $sectionId, string $name): string
{
    DB::table('cemetery_blocks')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'section_id' => $sectionId,
        'name' => $name,
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentPlot(
    string $municipalId,
    string $siteId,
    string $blockId,
    string $name,
    ?string $status,
    string $occupancyMode = 'single',
    int $capacity = 1,
    string $type = 'lawn_lot',
): string {
    DB::table('cemetery_plots')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'cemetery_site_id' => $siteId,
        'block_id' => $blockId,
        'name' => $name,
        'type' => $type,
        'status' => $status,
        'occupancy_mode' => $occupancyMode,
        'capacity' => $capacity,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentVerifiedDecedent(string $municipalId, string $lastName, string $firstName): string
{
    DB::table('cemetery_decedents')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'first_name' => $firstName,
        'last_name' => $lastName,
        'date_of_death' => '2026-06-01',
        'date_of_registration' => '2026-06-02',
        'vital_record_type' => 'death',
        'identity_status' => 'identified',
        'registration_status' => 'verified',
        'has_legal_name' => true,
        'registry_number' => 'REG-'.Str::upper(Str::random(6)),
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentReadyDecedent(string $municipalId, string $lastName, string $firstName): string
{
    $id = intermentVerifiedDecedent($municipalId, $lastName, $firstName);

    foreach (['death_certificate', 'burial_permit'] as $type) {
        DB::table('cemetery_decedent_documents')->insert([
            'id' => (string) Str::ulid(),
            'municipal_id' => $municipalId,
            'decedent_id' => $id,
            'type' => $type,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    return $id;
}

function intermentRecord(string $municipalId, string $decedentId, string $plotId, string $date, array $overrides = []): string
{
    DB::table('cemetery_interments')->insert(array_merge([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'decedent_id' => $decedentId,
        'plot_id' => $plotId,
        'interment_date' => $date,
        'type' => 'initial',
        'created_at' => now(),
        'updated_at' => now(),
    ], $overrides));

    return $id;
}

function intermentPayload(string $siteId, string $decedentId, string $plotId, array $overrides = []): array
{
    return array_merge([
        'cemetery_site_id' => $siteId,
        'decedent_id' => $decedentId,
        'plot_id' => $plotId,
        'interment_date' => '2026-06-20',
        'type' => 'initial',
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ], $overrides);
}

function movePayload(string $siteId, string $destinationPlotId, array $overrides = []): array
{
    return array_merge([
        'destination_cemetery_site_id' => $siteId,
        'destination_plot_id' => $destinationPlotId,
        'movement_date' => '2026-06-25',
        'reason' => 'Family requested relocation.',
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ], $overrides);
}

function closePayload(array $overrides = []): array
{
    return array_merge([
        'end_type' => 'exhumed',
        'ended_date' => '2026-06-30',
        'reason' => 'Family requested closure.',
        'requesting_party_name' => 'MARIA SANTOS',
        'requesting_party_relationship' => 'CHILD',
    ], $overrides);
}

function intermentLease(string $municipalId, string $plotId, string $leaseholderName): string
{
    DB::table('cemetery_plot_leases')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'plot_id' => $plotId,
        'leaseholder_name' => $leaseholderName,
        'leaseholder_contact' => '09994587692',
        'leaseholder_relationship' => 'CHILD',
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function intermentStaffUser(): User
{
    $id = (string) Str::ulid();

    DB::table('users')->insert([
        'id' => $id,
        'full_name' => 'Cemetery Admin',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return User::query()->findOrFail($id);
}
