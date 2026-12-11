<?php

namespace App\External\Api\Controllers\Announcement;

use App\Core\Announcement\Actions\TogglePublishAnnouncementAction;
use App\Core\Announcement\Actions\NotifyPublishedAnnouncement;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

class TogglePublishAnnouncementController extends Controller
{
    public function __construct(
        private TogglePublishAnnouncementAction $togglePublish,
    ) {
    }

    public function __invoke(NotifyPublishedAnnouncement $notifications, \Illuminate\Http\Request $request, string $announcement): RedirectResponse
    {
        $request->validate(['is_published' => ['sometimes', 'boolean'], 'notify_mobile' => ['sometimes', 'boolean'], 'notification_summary' => ['nullable', 'string', 'max:240']]);
        $updated = $this->togglePublish->execute($announcement, app('municipal_id'), $request->has('is_published') ? $request->boolean('is_published') : null);

        return back()->with(
            'success',
            ($updated->is_published ? 'Announcement published.' : 'Announcement unpublished.').$notifications->feedback($updated, $request->boolean('notify_mobile'), $request->input('notification_summary')),
        );
    }
}
