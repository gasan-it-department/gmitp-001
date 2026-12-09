<?php

namespace App\External\Web\Controllers\Public\Home;

use App\Core\Announcement\Actions\GetClientAnnouncementsAction;
use App\Core\Establishment\Models\Establishment;
use App\Core\Event\Actions\GetClientEventsAction;
use App\External\Api\Resources\Announcement\ClientAnnouncementListResource;
use App\External\Api\Resources\Event\Client\ClientEventListResource;
use App\Http\Controllers\Controller;
use Inertia\Inertia;
use Inertia\Response;

class ShowHomePageController extends Controller
{
    public function __invoke(
        GetClientAnnouncementsAction $getClientAnnouncementsAction,
        GetClientEventsAction $getClientEventsAction,
    ): Response {
        $municipality = app('current_municipality');

        $announcements = $getClientAnnouncementsAction->execute(app('municipal_id'));
        $events = $getClientEventsAction->execute(app('municipal_id'), 5);
        return Inertia::render('Public/Home/HomePage', [
            'announcements' => ClientAnnouncementListResource::collection($announcements),
            'events' => ClientEventListResource::collection($events),
            'featuredEstablishments' => fn () => $municipality->slug === 'gasan-4905'
                ? Establishment::publishedForMunicipality($municipality->id)
                    ->with(['media' => fn ($query) => $query->where('collection_name', 'cover')])
                    ->latest('created_at')
                    ->orderByDesc('id')
                    ->limit(4)
                    ->get()
                    ->map(fn (Establishment $listing) => [
                        'id' => $listing->id,
                        'type' => $listing->type->value,
                        'name' => $listing->name,
                        'barangay_name' => $listing->barangay_name,
                        'cover_url' => $listing->getFirstMedia('cover')?->getAvailableUrl(['optimized']),
                    ])
                : [],
        ]);
    }
}
