<?php

use App\Core\Municipality\Models\Municipality;
use App\Core\Users\Models\Permission;
use App\Core\Users\Models\User;
use App\Http\Middleware\Admin\AdminGuardMiddleware;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\Municipality\SetMunicipalityContext;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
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

    $this->migrations = [
        require database_path('migrations/2026_06_14_000001_create_cemetery_decedents_table.php'),
        require database_path('migrations/2026_06_14_000002_create_cemetery_sites_table.php'),
        require database_path('migrations/2026_06_14_000003_create_cemetery_sections_table.php'),
        require database_path('migrations/2026_06_14_000004_create_cemetery_blocks_table.php'),
        require database_path('migrations/2026_06_14_000005_create_cemetery_plots_table.php'),
        require database_path('migrations/2026_06_14_000007_create_cemetery_unidentified_details_table.php'),
        require database_path('migrations/2026_06_14_000009_create_cemetery_interments_table.php'),
        require database_path('migrations/2026_06_15_000001_add_cemetery_decedent_registration_fields.php'),
    ];

    foreach ($this->migrations as $migration) {
        $migration->up();
    }

    $this->gasan = registryFilterMunicipality('1', 'Gasan', 'gasan', 'GAS');
    $this->boac = registryFilterMunicipality('2', 'Boac', 'boac', 'BOA');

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

    Schema::dropIfExists('psgc_barangays');
    Schema::dropIfExists('psgc_municipalities');
    Schema::dropIfExists('users');
    Schema::dropIfExists('municipalities');
});

it('searches Decedent records case-insensitively and stays tenant scoped', function () {
    $match = registryFilterDecedent($this->gasan->id, [
        'first_name' => 'JUAN',
        'last_name' => 'SANTOS',
        'registry_number' => 'REG-2024-001',
        'date_of_death' => '2024-03-08',
    ]);
    registryFilterDecedent($this->gasan->id, [
        'first_name' => 'MARIA',
        'last_name' => 'CRUZ',
        'registry_number' => 'REG-2024-002',
        'date_of_death' => '2024-04-01',
    ]);
    registryFilterDecedent($this->boac->id, [
        'first_name' => 'JUAN',
        'last_name' => 'BOAC',
        'registry_number' => 'REG-BOAC-001',
        'date_of_death' => '2024-03-08',
    ]);

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'search' => 'juan',
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Cemetery/Admin/Decedents/List/ListDecedents')
            ->where('filters.search', 'juan')
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $match)
            ->where('decedents.data.0.full_name', 'SANTOS, JUAN'));
});

it('searches full Decedent names across fields without mixing records or reference numbers', function () {
    $name = [
        'first_name' => 'JUAN MIGUEL',
        'middle_name' => 'DE LEON',
        'last_name' => 'DELA CRUZ',
        'suffix' => 'JR',
    ];
    $match = registryFilterDecedent($this->gasan->id, $name);
    registryFilterDecedent($this->boac->id, $name);
    registryFilterDecedent($this->gasan->id, [
        'first_name' => 'JUAN MIGUEL',
        'last_name' => 'SANTOS',
        'registry_number' => 'REG-DELA CRUZ',
    ]);
    registryFilterDecedent($this->gasan->id, [
        'first_name' => 'PEDRO',
        'last_name' => 'DELA CRUZ',
    ]);
    $memorial = registryFilterDecedent($this->gasan->id, [
        'first_name' => null,
        'last_name' => null,
        'has_legal_name' => false,
        'memorial_name' => 'BABY ROSA',
        'death_certificate_no' => 'DC 2024-018',
    ]);

    $search = fn (string $terms) => $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'search' => $terms,
    ]))->assertOk();

    foreach (['Juan Miguel Dela Cruz', 'dela cruz,  juan miguel de leon jr', 'miguel cruz jr'] as $terms) {
        $search($terms)->assertInertia(fn (Assert $page) => $page
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $match));
    }

    foreach (['baby rosa', 'dc 2024-018'] as $terms) {
        $search($terms)->assertInertia(fn (Assert $page) => $page
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $memorial));
    }

    $search('juan no-match')->assertInertia(fn (Assert $page) => $page->has('decedents.data', 0));
    $search('%')->assertInertia(fn (Assert $page) => $page->has('decedents.data', 0));
});

it('checks decedent identity before registration and returns only current tenant burial details', function () {
    $this->withMiddleware();
    $this->withoutMiddleware([SetMunicipalityContext::class, AdminGuardMiddleware::class, HandleInertiaRequests::class]);
    $permissions = require database_path('migrations/2025_12_16_160234_create_permission_tables.php');
    $permissions->up();

    try {
        $endpoint = route('decedents.registration-check');
        $identity = ['name_kind' => 'legal_name', 'first_name' => 'juan miguel', 'last_name' => 'dela cruz'];
        $this->postJson($endpoint, $identity)->assertUnauthorized();

        $userId = (string) Str::ulid();
        DB::table('users')->insert(['id' => $userId, 'full_name' => 'Registry Staff']);
        $staff = User::query()->findOrFail($userId);
        $staff->municipal_id = $this->gasan->id;
        $staff->givePermissionTo(Permission::findOrCreate('cemetery.access', 'web'));
        $this->actingAs($staff);
        $this->postJson($endpoint, $identity)->assertForbidden();
        $staff->givePermissionTo(Permission::findOrCreate('cemetery.decedents.manage', 'web'));

        $tenant = $this->gasan->id;
        $name = ['first_name' => 'JUAN MIGUEL', 'middle_name' => 'REYES', 'last_name' => 'DELA  CRUZ', 'suffix' => 'JR'];
        $strong = registryFilterDecedent($tenant, $name + ['date_of_birth' => '1951-09-01', 'notes' => 'Private note']);
        $sameName = registryFilterDecedent($tenant, [
            'first_name' => 'Juan  Miguel',
            'last_name' => 'Dela Cruz',
            'date_of_birth' => null,
            'date_of_death' => null,
        ]);
        registryFilterDecedent($this->boac->id, $name + ['date_of_birth' => '1951-09-01']);
        registryFilterDecedent($tenant, ['first_name' => 'JUAN', 'last_name' => 'DELA CRUZ']);
        registryFilterDecedent($tenant, $name + ['deleted_at' => now()]);
        $memorial = registryFilterDecedent($tenant, [
            'first_name' => null, 'last_name' => null, 'has_legal_name' => false, 'memorial_name' => 'BABY ROSA',
        ]);

        $site = registryFilterSite($tenant);
        $block = registryFilterBlock($tenant, registryFilterSection($tenant, $site));
        $plot = registryFilterPlot($tenant, $site, $block);
        registryFilterInterment($tenant, $strong, $plot);
        registryFilterInterment($tenant, $sameName, $plot, ['ended_at' => now(), 'end_type' => 'exhumed']);

        $this->postJson($endpoint, $identity)
            ->assertOk()
            ->assertJsonCount(2, 'candidates')
            ->assertJsonFragment(['id' => $strong, 'same_birth_date' => false, 'same_death_date' => false]);

        $this->postJson($endpoint, $identity + ['date_of_birth' => '1951-09-01', 'date_of_death' => '2024-03-08'])
            ->assertOk()
            ->assertJsonPath('candidates.0.id', $strong)
            ->assertJsonPath('candidates.0.same_birth_date', true)
            ->assertJsonPath('candidates.0.same_death_date', true)
            ->assertJsonPath('candidates.0.registration_status', 'Verified')
            ->assertJsonPath('candidates.0.current_burial', ['site' => 'GASAN CENTRAL', 'section' => 'NEW ANNEX', 'block' => 'GENERAL', 'plot' => 'LOT 1'])
            ->assertJsonMissingPath('candidates.0.notes')
            ->assertJsonPath('candidates.1.id', $sameName)
            ->assertJsonPath('candidates.1.date_of_death', null)
            ->assertJsonPath('candidates.1.current_burial', null)
            ->assertJsonPath('more', false);

        $this->postJson($endpoint, ['name_kind' => 'memorial_name', 'memorial_name' => 'Baby Rosa'])
            ->assertOk()->assertJsonCount(1, 'candidates')->assertJsonPath('candidates.0.id', $memorial);
        $this->postJson($endpoint, array_replace($identity, ['last_name' => 'No match']))->assertExactJson(['candidates' => [], 'more' => false]);
        $this->postJson($endpoint, array_replace($identity, ['first_name' => '']))->assertUnprocessable()->assertJsonValidationErrors('first_name');
        $this->postJson($endpoint, $identity + ['date_of_birth' => '1951-09-01', 'date_of_death' => '1950-09-01'])
            ->assertUnprocessable()->assertJsonValidationErrors('date_of_death');

        for ($i = 0; $i < 10; $i++) {
            registryFilterDecedent($tenant, $name + ['date_of_birth' => null]);
        }
        $this->postJson($endpoint, $identity + ['date_of_birth' => '1951-09-01'])
            ->assertOk()->assertJsonCount(10, 'candidates')->assertJsonPath('candidates.0.id', $strong)->assertJsonPath('more', true);

        app()->instance('municipal_id', $this->boac->id);
        $this->postJson($endpoint, $identity)->assertForbidden();
    } finally {
        $permissions->down();
    }
});

it('filters by statuses death year and unidentified case reference', function () {
    $unidentified = registryFilterDecedent($this->gasan->id, [
        'first_name' => null,
        'last_name' => null,
        'identity_status' => 'unidentified',
        'registration_status' => 'pending_review',
        'has_legal_name' => false,
        'registry_number' => null,
        'date_of_death' => '2025-01-10',
    ]);
    registryFilterUnidentifiedDetail($this->gasan->id, $unidentified, 'CASE-GSN-2025-0001');
    registryFilterDecedent($this->gasan->id, [
        'first_name' => 'BULMA',
        'last_name' => 'BRIEFS',
        'identity_status' => 'identified',
        'registration_status' => 'verified',
        'date_of_death' => '2024-01-10',
    ]);

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'search' => 'case-gsn',
        'registration_status' => 'pending_review',
        'identity_status' => 'unidentified',
        'vital_record_type' => 'death',
        'death_year' => 2025,
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.search', 'case-gsn')
            ->where('filters.registration_status', 'pending_review')
            ->where('filters.identity_status', 'unidentified')
            ->where('filters.vital_record_type', 'death')
            ->where('filters.death_year', 2025)
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $unidentified));
});

it('filters interred and unassigned records and keeps query strings in pagination links', function () {
    $site = registryFilterSite($this->gasan->id);
    $block = registryFilterBlock($this->gasan->id, registryFilterSection($this->gasan->id, $site));
    $interred = registryFilterDecedent($this->gasan->id, [
        'first_name' => 'GOKU',
        'last_name' => 'SON',
        'date_of_death' => '2024-02-01',
    ]);
    $plot = registryFilterPlot($this->gasan->id, $site, $block);
    registryFilterInterment($this->gasan->id, $interred, $plot);

    for ($i = 1; $i <= 11; $i++) {
        registryFilterDecedent($this->gasan->id, [
            'first_name' => 'JUAN',
            'last_name' => 'PAGE '.$i,
            'date_of_death' => '2024-03-01',
        ]);
    }

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'interment_status' => 'interred',
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.interment_status', 'interred')
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $interred));

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'search' => 'juan',
        'death_year' => 2024,
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.search', 'juan')
            ->where('filters.death_year', 2024)
            ->where('decedents.meta.total', 11)
            ->where('decedents.meta.links.2.label', '2')
            ->where('decedents.meta.links.2.url', fn (?string $url) => str_contains((string) $url, 'search=juan')
                && str_contains((string) $url, 'death_year=2024')));
});

it('counts registry statuses across all pages with the same search and filters', function () {
    $tenant = $this->gasan->id;
    $site = registryFilterSite($tenant);
    $block = registryFilterBlock($tenant, registryFilterSection($tenant, $site));
    $plot = registryFilterPlot($tenant, $site, $block);
    $seed = fn (array $values = []) => registryFilterDecedent($tenant, $values + ['last_name' => 'REYES']);

    for ($i = 0; $i < 10; $i++) {
        $seed(['date_of_registration' => '2024-04-01']);
    }

    $interred = $seed();
    registryFilterInterment($tenant, $interred, $plot);
    registryFilterInterment($tenant, $interred, $plot, ['voided_at' => now()]);
    registryFilterInterment($tenant, $seed(), $plot, ['voided_at' => now()]);
    foreach (['exhumed', 'transferred_out'] as $outcome) {
        registryFilterInterment($tenant, $seed(), $plot, ['ended_at' => now(), 'end_type' => $outcome]);
    }

    $seed(['date_of_death' => '2023-01-01']);
    $seed(['last_name' => 'CRUZ']);
    $seed(['deleted_at' => now()]);
    registryFilterDecedent($this->boac->id, ['last_name' => 'REYES']);

    $get = fn (array $query = []) => $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
    ] + $query))->assertOk();
    $get()->assertInertia(fn (Assert $page) => $page
        ->where('summary', ['total' => 16, 'awaiting_plot' => 13, 'interred' => 1]));

    $filters = ['search' => 'reyes', 'death_year' => 2024];
    foreach ([1 => 10, 2 => 4] as $pageNumber => $pageCount) {
        $get($filters + ['page' => $pageNumber])->assertInertia(fn (Assert $page) => $page
            ->has('decedents.data', $pageCount)
            ->where('decedents.meta.total', 14)
            ->where('decedents.meta.current_page', $pageNumber)
            ->where('summary', ['total' => 14, 'awaiting_plot' => 11, 'interred' => 1]));
    }

    $get($filters + ['interment_status' => 'interred'])->assertInertia(fn (Assert $page) => $page
        ->where('summary', ['total' => 1, 'awaiting_plot' => 0, 'interred' => 1]));
    $get($filters + ['interment_status' => 'unassigned'])->assertInertia(fn (Assert $page) => $page
        ->where('summary', ['total' => 11, 'awaiting_plot' => 11, 'interred' => 0]));
    $get($filters + ['interment_status' => 'exhumed'])->assertInertia(fn (Assert $page) => $page
        ->where('summary', ['total' => 1, 'awaiting_plot' => 0, 'interred' => 0]));
    $get(['search' => 'no match'])->assertInertia(fn (Assert $page) => $page
        ->where('summary', ['total' => 0, 'awaiting_plot' => 0, 'interred' => 0]));
});

it('shows final cemetery outcomes separately from unassigned records', function () {
    $site = registryFilterSite($this->gasan->id);
    $block = registryFilterBlock($this->gasan->id, registryFilterSection($this->gasan->id, $site));
    $plot = registryFilterPlot($this->gasan->id, $site, $block);

    $transferredOut = registryFilterDecedent($this->gasan->id, [
        'first_name' => 'VEGETA',
        'last_name' => 'PRINCE',
        'date_of_death' => '2024-04-01',
    ]);
    registryFilterInterment($this->gasan->id, $transferredOut, $plot, [
        'ended_at' => now(),
        'ended_by' => null,
        'end_type' => 'transferred_out',
        'end_reason' => 'TRANSFERRED TO BOAC CEMETERY',
        'transfer_destination' => 'BOAC CEMETERY',
    ]);

    $unassigned = registryFilterDecedent($this->gasan->id, [
        'first_name' => 'KRILLIN',
        'last_name' => 'MONK',
        'date_of_death' => '2024-04-02',
    ]);

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'search' => 'vegeta',
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $transferredOut)
            ->where('decedents.data.0.interment_status', 'transferred_out')
            ->where('decedents.data.0.plot_label', 'LOT 1'));

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'interment_status' => 'transferred_out',
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.interment_status', 'transferred_out')
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $transferredOut));

    $this->get(route('cemetery.admin.decedents.list.page', [
        'municipality' => $this->gasan->slug,
        'interment_status' => 'unassigned',
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.interment_status', 'unassigned')
            ->has('decedents.data', 1)
            ->where('decedents.data.0.id', $unassigned));
});

function registryFilterMunicipality(string $psgcMunicipalityId, string $name, string $slug, string $code): Municipality
{
    return Municipality::query()->create([
        'id' => (string) Str::ulid(),
        'psgc_municipal_id' => $psgcMunicipalityId,
        'name' => $name,
        'slug' => $slug,
        'municipal_code' => $code,
        'is_active' => true,
        'zip_code' => '4905',
    ]);
}

function registryFilterDecedent(string $municipalId, array $overrides = []): string
{
    DB::table('cemetery_decedents')->insert(array_merge([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'first_name' => 'JUAN',
        'last_name' => 'SANTOS',
        'date_of_death' => '2024-03-08',
        'date_of_registration' => '2024-03-09',
        'vital_record_type' => 'death',
        'identity_status' => 'identified',
        'registration_status' => 'verified',
        'has_legal_name' => true,
        'registry_number' => 'REG-'.Str::upper(Str::random(6)),
        'death_certificate_no' => 'DC-'.Str::upper(Str::random(6)),
        'created_at' => now(),
        'updated_at' => now(),
    ], $overrides));

    return $id;
}

function registryFilterUnidentifiedDetail(string $municipalId, string $decedentId, string $caseReference): void
{
    DB::table('cemetery_unidentified_details')->insert([
        'id' => (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'decedent_id' => $decedentId,
        'case_reference' => $caseReference,
        'date_found' => '2025-01-10',
        'found_location' => 'GASAN',
        'reporting_agency' => 'PNP',
        'physical_description' => 'UNIDENTIFIED MALE',
        'requires_medico_legal' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);
}

function registryFilterSite(string $municipalId): string
{
    DB::table('cemetery_sites')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'name' => 'GASAN CENTRAL',
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function registryFilterSection(string $municipalId, string $siteId): string
{
    DB::table('cemetery_sections')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'cemetery_site_id' => $siteId,
        'name' => 'NEW ANNEX',
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function registryFilterBlock(string $municipalId, string $sectionId): string
{
    DB::table('cemetery_blocks')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'section_id' => $sectionId,
        'name' => 'GENERAL',
        'status' => 'active',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function registryFilterPlot(string $municipalId, string $siteId, string $blockId): string
{
    DB::table('cemetery_plots')->insert([
        'id' => $id = (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'cemetery_site_id' => $siteId,
        'block_id' => $blockId,
        'name' => 'LOT 1',
        'type' => 'lawn_lot',
        'status' => 'occupied',
        'capacity' => 1,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $id;
}

function registryFilterInterment(string $municipalId, string $decedentId, string $plotId, array $overrides = []): void
{
    DB::table('cemetery_interments')->insert(array_merge([
        'id' => (string) Str::ulid(),
        'municipal_id' => $municipalId,
        'decedent_id' => $decedentId,
        'plot_id' => $plotId,
        'interment_date' => '2024-03-10',
        'type' => 'initial',
        'created_at' => now(),
        'updated_at' => now(),
    ], $overrides));
}
