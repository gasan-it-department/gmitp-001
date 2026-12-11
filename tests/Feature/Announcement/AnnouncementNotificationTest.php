<?php

use App\Core\Announcement\Actions\NotifyPublishedAnnouncement;
use App\Core\Announcement\Models\Announcement;
use App\Http\Middleware\Admin\AdminGuardMiddleware;
use App\Http\Middleware\Municipality\SetMunicipalityContext;
use App\Shared\Aga\Jobs\SendAgaNotificationJob;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

beforeEach(function () {
    Schema::create('announcements', function (Blueprint $table) {
        $table->ulid('id')->primary();
        $table->ulid('municipal_id');
        $table->string('title');
        $table->text('content');
        $table->boolean('is_published');
        $table->timestamps();
        $table->softDeletes();
    });
    Bus::fake();
    config(['services.aga_notifications' => ['enabled' => true, 'schema' => 'test', 'url' => 'https://example.test/send', 'secret' => 'fake']]);
    app()->instance('current_municipality', (object) ['name' => 'Gasan']);
    $this->municipalId = (string) Str::ulid();
    app()->instance('municipal_id', $this->municipalId);
    DB::table('announcements')->insert([
        'id' => $this->announcementId = (string) Str::ulid(),
        'municipal_id' => $this->municipalId,
        'title' => 'Park hours',
        'content' => 'Open at noon.',
        'is_published' => true,
    ]);
});

afterEach(function () {
    Schema::dropIfExists('announcements');
});

it('queues an all-device alert only for an opted-in publication', function () {
    $post = Announcement::findOrFail($this->announcementId);
    $sender = new NotifyPublishedAnnouncement;
    $sender->feedback($post, true, null);
    $post->becamePublished = true;
    $sender->feedback($post, false, null);
    Bus::assertNothingDispatched();
    $sender->feedback($post, true, 'New hours today.');
    Bus::assertDispatched(SendAgaNotificationJob::class, fn ($job) => $job->notification->toArray() === [
        'schema' => 'test', 'audience' => 'all', 'title' => 'Gasan - Park hours', 'message' => 'New hours today.',
    ]);
});

it('sends for an existing published announcement and requires fresh confirmation to repeat', function () {
    $this->withoutMiddleware([SetMunicipalityContext::class, Authenticate::class, AdminGuardMiddleware::class]);
    $url = route('api.announcement.notifications.store', ['announcement' => $this->announcementId]);
    $request = ['notification_summary' => 'Open at noon today.', 'schema' => 'test', 'request_id' => (string) Str::uuid()];

    $this->post($url, $request)->assertSessionHas('success', 'Test notification queued.');
    $this->postJson($url, $request)->assertUnprocessable()->assertJsonValidationErrors('notification_summary');
    Bus::assertDispatchedTimes(SendAgaNotificationJob::class, 1);
    $this->post($url, array_replace($request, ['request_id' => (string) Str::uuid()]))->assertSessionHas('success');
    Bus::assertDispatchedTimes(SendAgaNotificationJob::class, 2);
});

it('queues once when an opted-in publish request is submitted twice', function () {
    $this->withoutMiddleware([SetMunicipalityContext::class, Authenticate::class, AdminGuardMiddleware::class]);
    config(['activitylog.enabled' => false]);
    DB::table('announcements')->where('id', $this->announcementId)->update(['is_published' => false]);
    $url = route('api.announcement.publish', ['announcement' => $this->announcementId]);
    $request = ['is_published' => true, 'notify_mobile' => true, 'notification_summary' => 'Open at noon today.'];

    $this->patch($url, $request)->assertSessionHas('success', 'Announcement published. Test notification queued.');
    $this->patch($url, $request)->assertSessionHas('success', 'Announcement published.');
    Bus::assertDispatchedTimes(SendAgaNotificationJob::class, 1);
});

it('blocks draft, cross-municipality, and stale-schema sends', function () {
    $this->withoutMiddleware([SetMunicipalityContext::class, Authenticate::class, AdminGuardMiddleware::class]);
    $url = route('api.announcement.notifications.store', ['announcement' => $this->announcementId]);
    $request = ['notification_summary' => 'Open at noon today.', 'schema' => 'test', 'request_id' => (string) Str::uuid()];

    $this->postJson($url, array_replace($request, ['schema' => 'app_main_schema']))->assertUnprocessable();
    DB::table('announcements')->where('id', $this->announcementId)->update(['is_published' => false]);
    $this->postJson($url, $request)->assertUnprocessable();
    app()->instance('municipal_id', (string) Str::ulid());
    $this->postJson($url, $request)->assertNotFound();
    Bus::assertNothingDispatched();
});
