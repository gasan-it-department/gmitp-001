<?php

namespace App\External\Api\Controllers\Announcement;

use App\Core\Announcement\Actions\UpdateAnnouncementAction;
use App\Core\Announcement\Dto\UpdateAnnouncementDto;
use App\External\Api\Request\Announcement\UpdateAnnouncementRequest;
use App\Core\Announcement\Actions\NotifyPublishedAnnouncement;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

class UpdateAnnouncementController extends Controller
{
    public function __construct(
        private UpdateAnnouncementAction $updateAnnouncement,
    ) {
    }

    public function __invoke(NotifyPublishedAnnouncement $notifications, UpdateAnnouncementRequest $request, string $announcement): RedirectResponse
    {
        $updated = $this->updateAnnouncement->execute(
            $announcement,
            UpdateAnnouncementDto::fromRequest($request, app('municipal_id')),
        );

        return back()->with('success', ('Announcement updated.').$notifications->feedback($updated, $request->boolean('notify_mobile'), $request->input('notification_summary')));
    }
}
