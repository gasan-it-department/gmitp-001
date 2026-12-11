<?php

namespace App\External\Api\Controllers\Announcement;

use App\Core\Announcement\Actions\StoreAnnouncementAction;
use App\Core\Announcement\Dto\StoreAnnouncementDto;
use App\External\Api\Request\Announcement\StoreAnnouncementRequest;
use App\Core\Announcement\Actions\NotifyPublishedAnnouncement;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

class StoreAnnouncementController extends Controller
{
    public function __construct(
        private StoreAnnouncementAction $storeAnnouncement,
    ) {
    }

    public function __invoke(NotifyPublishedAnnouncement $notifications, StoreAnnouncementRequest $request): RedirectResponse
    {
        $updated = $this->storeAnnouncement->execute(
            StoreAnnouncementDto::fromRequest($request, app('municipal_id')),
        );

        return redirect()->route('announcement.admin.index', ['municipality' => app('current_municipality')->slug])->with('success', ('Announcement created.').$notifications->feedback($updated, $request->boolean('notify_mobile'), $request->input('notification_summary')));
    }
}
