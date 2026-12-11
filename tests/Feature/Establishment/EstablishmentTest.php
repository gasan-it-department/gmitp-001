<?php

use App\Core\Establishment\Enums\EstablishmentType;
use App\Core\Establishment\Models\Establishment;
use App\Core\Municipality\Models\Municipality;
use App\Core\Users\Models\Role;
use App\Core\Users\Models\User;
use Database\Seeders\EstablishmentPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    Storage::fake('public');
    config(['media-library.disk_name' => 'public']);
    $this->seed(EstablishmentPermissionSeeder::class);
    Role::findOrCreate('admin', 'web');
    $region = DB::table('psgc_regions')->insertGetId(['psgc_code' => '170000000', 'name' => 'MIMAROPA']);
    $province = DB::table('psgc_provinces')->insertGetId([
        'region_id' => $region, 'psgc_code' => '174000000', 'name' => 'Marinduque',
    ]);
    $psgcCodes = ['Gasan' => '174003000', 'Boac' => '174001000'];
    foreach (['Gasan' => '4905', 'Boac' => '4900'] as $name => $zip) {
        $slug = strtolower($name);
        $psgcMunicipality = DB::table('psgc_municipalities')->insertGetId([
            'region_id' => $region, 'province_id' => $province, 'psgc_code' => $psgcCodes[$name], 'name' => $name,
        ]);
        $town = Municipality::create(['id' => (string) Str::ulid(), 'name' => $name, 'slug' => $slug,
            'municipal_code' => $zip, 'zip_code' => $zip, 'is_active' => true, 'psgc_municipal_id' => $psgcMunicipality]);
        $barangays = $name === 'Gasan' ? ['Pinggan', 'Bahi', 'Retired barangay'] : ['Isok I'];
        foreach ($barangays as $index => $barangay) {
            DB::table('psgc_barangays')->insert([
                'municipality_id' => $psgcMunicipality,
                'psgc_code' => substr($psgcCodes[$name], 0, 6).str_pad((string) ($index + 1), 3, '0', STR_PAD_LEFT),
                'name' => $barangay,
                'deleted_at' => $barangay === 'Retired barangay' ? now() : null,
            ]);
        }
        $admin = User::factory()->create(['municipal_id' => $town->id]);
        $admin->assignRole('admin');
        $admin->givePermissionTo(['establishment.access', 'establishment.view', 'establishment.manage',
            'establishment.publish', 'establishment.delete']);
        $this->$slug = $admin;
    }
    $this->actingAs($this->gasan)->withHeader('X-Municipality-Slug', 'gasan');
    $this->endpoint = '/api/establishments';
});

it('uses active barangays of the listing municipality and allows drafts without one', function () {
    $psgcId = Municipality::findOrFail($this->gasan->municipal_id)->psgc_municipal_id;
    $this->getJson('/api/gmitp-001-psgc/barangays/'.$psgcId)->assertOk()
        ->assertJsonCount(2)->assertJsonPath('0.name', 'Bahi')->assertJsonPath('1.name', 'Pinggan');

    $draft = ['name' => 'Beach House', 'type' => 'resort'];
    $id = $this->postJson($this->endpoint, $draft)->assertCreated()->assertJsonPath('data.barangay_name', null)->json('data.id');
    $path = $this->endpoint.'/'.$id;

    foreach (['Isok I', 'Retired barangay', 'Free text'] as $invalid) {
        $this->postJson($this->endpoint, $draft + ['barangay_name' => $invalid])
            ->assertUnprocessable()->assertJsonValidationErrors('barangay_name');
        $this->patchJson($path, ['barangay_name' => $invalid])
            ->assertUnprocessable()->assertJsonValidationErrors('barangay_name');
    }

    $this->patchJson($path, ['barangay_name' => 'Bahi'])->assertOk()->assertJsonPath('data.barangay_name', 'Bahi');
    $this->patchJson($path, ['barangay_name' => ''])->assertOk()->assertJsonPath('data.barangay_name', null);

    $this->patchJson($path, ['barangay_name' => 'Pinggan'])->assertOk();
    DB::table('psgc_barangays')->where('municipality_id', $psgcId)->where('name', 'Pinggan')->update(['deleted_at' => now()]);
    $this->patchJson($path.'/publish', ['is_published' => true])->assertUnprocessable()
        ->assertJsonPath('errors.barangay_name.0', 'Select an active barangay in this municipality.');
});

it('publishes minimal listings with private staff records and dynamic public descriptions', function (string $type, string $inquiries) {
    $id = $this->postJson($this->endpoint, [
        'name' => 'Sunrise', 'type' => $type, 'barangay_name' => 'Bahi', 'address' => 'Beach Road',
        'owner_name' => 'Owner Example', 'contact_person' => 'Manager Example',
    ])->assertCreated()->assertJsonPath('data.owner_name', 'Owner Example')->json('data.id');
    $path = $this->endpoint.'/'.$id;
    $this->patchJson($path.'/publish', ['is_published' => true])->assertOk()->assertJsonPath('data.description', null);
    $this->getJson($this->endpoint)->assertJsonPath('data.0.contact_person', 'Manager Example');
    $this->patchJson($path, ['description' => 'Custom text'])->assertOk();
    $api = '/api/v1/establishments';
    $this->getJson($api.'/'.$id)->assertJsonPath('data.description', 'Custom text')->assertJsonMissingPath('data.owner_name');
    $this->patchJson($path, ['description' => null, 'name' => 'Sunset', 'contact_person' => 'New manager'])
        ->assertOk()->assertJsonPath('data.contact_person', 'New manager');
    $this->assertDatabaseHas('establishment_listings', ['id' => $id, 'description' => null]);
    auth()->logout();
    $expected = "Sunset is a {$type} located in Barangay Bahi, Gasan, Marinduque. For {$inquiries}, please contact the establishment directly.";
    foreach ([$api => 'data.0', $api.'/'.$id => 'data'] as $url => $key) {
        $this->getJson($url)->assertOk()->assertJsonPath($key.'.description', $expected)
            ->assertJsonMissingPath($key.'.owner_name')->assertJsonMissingPath($key.'.contact_person')
            ->assertJsonPath($key.'.cover', null)->assertJsonCount(0, $key.'.gallery');
    }
    $this->withoutVite();
    $this->get('/gasan/establishments/'.$id)->assertInertia(fn ($page) => $page
        ->where('listing.description', $expected)->missing('listing.owner_name')->missing('listing.contact_person'));
})->with([['hotel', 'room availability and current rates'], ['resort', 'amenities, entrance fees, and availability']]);

it('manages the posting lifecycle with scoped media and validates the resulting listing', function () {
    $id = $this->postJson($this->endpoint, ['name' => 'Beach House', 'type' => 'resort'])
        ->assertCreated()->assertJsonPath('data.is_published', false)->json('data.id');
    $path = $this->endpoint.'/'.$id;
    $this->patchJson($path.'/publish', ['is_published' => true])->assertUnprocessable()
        ->assertJsonValidationErrors(['address', 'barangay_name']);
    $this->patchJson($path, ['latitude' => 13])->assertUnprocessable();
    $this->patchJson($path, ['meta' => ['arbitrary' => 'value']])->assertUnprocessable();
    $this->patchJson($path, ['description' => 'Beach cottages', 'barangay_name' => 'Pinggan',
        'address' => 'Beach Road', 'contact_number' => '09171234567', 'landline' => '042 123 4567'])->assertOk();
    $this->patchJson($path.'/publish', ['is_published' => true])->assertOk()
        ->assertJsonPath('data.cover', null)->assertJsonCount(0, 'data.gallery');
    $this->getJson('/api/v1/establishments/'.$id)->assertOk()
        ->assertJsonPath('data.contact_number', '09171234567')->assertJsonPath('data.landline', '042 123 4567')
        ->assertJsonPath('data.cover', null)->assertJsonCount(0, 'data.gallery');
    $photo = fn ($name) => UploadedFile::fake()->image($name.'.jpg', 1400, 800);
    $first = $this->patchJson($path, ['description' => 'Beach cottages', 'barangay_name' => 'Pinggan',
        'address' => 'Beach Road', 'latitude' => 13.123456, 'longitude' => 121.123456,
        'meta' => ['amenities' => ['Wi-Fi']], 'cover' => $photo('front'), 'gallery' => [$photo('pool')]])
        ->assertOk()->assertJsonCount(1, 'data.gallery')->assertJsonPath('data.latitude', '13.123456')->json('data');
    $listing = Establishment::findOrFail($id);
    expect($listing->type)->toBe(EstablishmentType::RESORT);
    $cover = $listing->getFirstMedia('cover');
    $galleryPhoto = $listing->getFirstMedia('gallery');
    foreach ([[$cover, $first['cover']], [$galleryPhoto, $first['gallery'][0]]] as [$media, $responsePhoto]) {
        expect($media->hasGeneratedConversion('optimized'))->toBeTrue()
            ->and($responsePhoto['url'])->toBe($media->getUrl('optimized'));
        $image = getimagesize($media->getPath('optimized'));
        expect($image[0])->toBe(1200)->and($image['mime'])->toBe('image/webp');
    }

    // Older photo records can still be read before a conversion is generated.
    $galleryPhoto->update(['generated_conversions' => []]);
    $this->getJson($path)->assertOk()->assertJsonPath('data.gallery.0.url', $galleryPhoto->getUrl());
    $this->patchJson($path.'/publish', ['is_published' => true])->assertOk()->assertJsonPath('data.is_published', true);
    $this->patchJson($path, ['latitude' => null])->assertUnprocessable();
    $this->patchJson($path, ['address' => null, 'cover' => $photo('bad')])->assertUnprocessable();
    $this->patchJson($path, ['gallery' => array_map(fn ($i) => $photo('photo'.$i), range(1, 6))])->assertUnprocessable();
    $this->getJson($path)->assertOk()->assertJsonPath('data.cover.id', $first['cover']['id'])
        ->assertJsonPath('data.description', 'Beach cottages');
    $new = $this->patchJson($path, ['cover' => $photo('replacement'), 'remove_gallery_ids' => [$first['gallery'][0]['id']]])
        ->assertOk()->assertJsonCount(0, 'data.gallery')->json('data.cover.id');
    expect($new)->not->toBe($first['cover']['id']);
    $this->assertDatabaseMissing('media', ['id' => $first['cover']['id']]);
    $this->postJson($this->endpoint, ['name' => 'Beach House', 'type' => 'hotel'])->assertCreated();
    $this->getJson($this->endpoint.'?search=Beach&type=resort&is_published=1&per_page=1')
        ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $id);
    $this->patchJson($path.'/publish', ['is_published' => false])->assertOk();
    $this->deleteJson($path)->assertNoContent();
    $this->assertSoftDeleted('establishment_listings', ['id' => $id]);
    $this->getJson($path)->assertNotFound();
    $this->getJson($this->endpoint.'?type=resort')->assertOk()->assertJsonCount(0, 'data');
});

it('isolates listings and media by municipality and enforces staff permissions', function () {
    $data = ['name' => 'Inn', 'type' => 'hotel'];
    $this->postJson($this->endpoint, $data + ['municipal_id' => $this->boac->municipal_id])->assertUnprocessable();
    $this->postJson($this->endpoint, $data + ['is_published' => true])->assertUnprocessable();
    $own = $this->postJson($this->endpoint, $data)->assertCreated()->json('data.id');
    session()->invalidate();
    session()->save();
    $this->actingAs($this->boac)->withHeader('X-Municipality-Slug', 'boac');
    $path = $this->endpoint.'/'.$own;
    $this->getJson($this->endpoint)->assertOk()->assertJsonCount(0, 'data');
    $this->getJson($path)->assertNotFound();
    $this->patchJson($path, ['name' => 'Other'])->assertNotFound();
    $this->patchJson($path.'/publish', ['is_published' => false])->assertNotFound();
    $this->deleteJson($path)->assertNotFound();
    $foreign = $this->postJson($this->endpoint, $data + ['gallery' => [UploadedFile::fake()->image('foreign.jpg')]])
        ->assertCreated()->json('data.gallery.0.id');
    session()->invalidate();
    session()->save();
    $this->gasan->syncPermissions(['establishment.access', 'establishment.view', 'establishment.manage']);
    $this->actingAs($this->gasan)->withHeader('X-Municipality-Slug', 'gasan');
    $this->patchJson($path, ['remove_gallery_ids' => [$foreign]])->assertUnprocessable();
    $this->patchJson($path, ['is_published' => true])->assertUnprocessable();
    $this->patchJson($path.'/publish', ['is_published' => false])->assertForbidden();
    $this->deleteJson($path)->assertForbidden();
    $this->assertDatabaseHas('media', ['id' => $foreign]);
});

it('uploads and replaces six gallery photos in a single form submission', function () {
    $photos = fn (string $prefix) => array_map(
        fn (int $number) => UploadedFile::fake()->image($prefix.$number.'.jpg'),
        range(1, 6),
    );
    $headers = ['Accept' => 'application/json'];
    $created = $this->post($this->endpoint, [
        'name' => 'Beach Resort',
        'type' => 'resort',
        'cover' => UploadedFile::fake()->image('cover.jpg'),
        'gallery' => $photos('original-'),
    ], $headers)->assertCreated()->assertJsonCount(6, 'data.gallery')->json('data');
    $originalIds = array_column($created['gallery'], 'id');

    $updated = $this->post($this->endpoint.'/'.$created['id'], [
        '_method' => 'PATCH',
        'remove_gallery_ids' => array_map('strval', $originalIds),
        'gallery' => $photos('replacement-'),
    ], $headers)->assertOk()->assertJsonCount(6, 'data.gallery')
        ->assertJsonPath('data.cover.id', $created['cover']['id'])->json('data');

    expect(array_intersect($originalIds, array_column($updated['gallery'], 'id')))->toBeEmpty();
    expect(DB::table('media')->whereIn('id', $originalIds)->exists())->toBeFalse();
});

it('rolls back and reapplies the standalone migration', function () {
    $migration = require database_path('migrations/2026_12_07_000001_create_establishment_listings_table.php');
    $migration->down();
    expect(Schema::hasTable('establishment_listings'))->toBeFalse();
    $migration->up();
    expect(Schema::hasTable('establishment_listings'))->toBeTrue();
});

it('serves only the selected municipality’s published establishments to anonymous visitors', function () {
    auth()->logout();
    $create = function ($admin, string $name, string $type, bool $published) {
        $listing = new Establishment(compact('name', 'type'));
        $listing->municipal_id = $admin->municipal_id;
        $listing->is_published = $published;
        $listing->save();
        return $listing;
    };
    $resort = $create($this->gasan, 'Beach Resort', 'resort', true);
    $hotel = $create($this->gasan, 'Town Hotel', 'hotel', true);
    $draft = $create($this->gasan, 'Draft', 'hotel', false);
    $foreign = $create($this->boac, 'Other', 'hotel', true);
    $hotel->delete();
    $this->withoutVite();
    $path = '/gasan/establishments';
    $this->get($path)->assertOk()->assertInertia(fn ($p) => $p->component('Establishment/Public/Directory')->has('listings.data', 1)->where('listings.data.0.id', $resort->id));
    $this->get($path.'?type=hotel')->assertOk()->assertInertia(fn ($p) => $p->has('listings.data', 0));
    $this->get($path.'/'.$resort->id)->assertOk()->assertInertia(fn ($p) => $p->where('listing.id', $resort->id));
    foreach ([$draft, $foreign, $hotel] as $hidden) {
        $this->get($path.'/'.$hidden->id)->assertNotFound();
    }
});

it('features four recent published Gasan listings on the home page', function () {
    auth()->logout();
    $this->withoutVite();
    Municipality::findOrFail($this->gasan->municipal_id)->update(['slug' => 'gasan-4905']);

    foreach (range(1, 5) as $number) {
        $listing = Establishment::forceCreate([
            'municipal_id' => $this->gasan->municipal_id,
            'name' => 'Gasan Hotel '.$number,
            'type' => 'hotel',
            'is_published' => true,
            'created_at' => now()->subDays(10 - $number),
        ]);
    }

    $cover = $listing->addMedia(UploadedFile::fake()->image('cover.jpg'))->toMediaCollection('cover');
    Establishment::forceCreate([
        'municipal_id' => $this->gasan->municipal_id,
        'name' => 'Draft resort',
        'type' => 'resort',
    ]);
    Establishment::forceCreate([
        'municipal_id' => $this->gasan->municipal_id,
        'name' => 'Deleted resort',
        'type' => 'resort',
        'is_published' => true,
    ])->delete();
    Establishment::forceCreate([
        'municipal_id' => $this->boac->municipal_id,
        'name' => 'Foreign hotel',
        'type' => 'hotel',
        'is_published' => true,
    ]);

    $this->get('/gasan-4905/home')->assertOk()->assertInertia(fn ($page) => $page
        ->component('Public/Home/HomePage')
        ->has('featuredEstablishments', 4)
        ->where('featuredEstablishments.0.name', 'Gasan Hotel 5')
        ->where('featuredEstablishments.0.cover_url', $cover->getAvailableUrl(['optimized']))
        ->where('featuredEstablishments.3.name', 'Gasan Hotel 2'));
    $this->get('/boac/home')->assertOk()->assertInertia(fn ($page) => $page->has('featuredEstablishments', 0));
});
