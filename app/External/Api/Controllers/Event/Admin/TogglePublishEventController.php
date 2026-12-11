<?php

namespace App\External\Api\Controllers\Event\Admin;

use App\Core\Event\Actions\NotifyPublishedEvent;
use App\Core\Event\Actions\TogglePublishEventAction;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

class TogglePublishEventController extends Controller
{
    public function __construct(
        private TogglePublishEventAction $togglePublish,
    ) {
    }

    public function __invoke(\Illuminate\Http\Request $request, string $event, NotifyPublishedEvent $notifications): RedirectResponse
    {
        $request->validate(['is_published' => ['sometimes', 'boolean'], 'notify_mobile' => ['sometimes', 'boolean'], 'notification_summary' => ['nullable', 'string', 'max:240']]);
        $updated = $this->togglePublish->execute($event, app('municipal_id'), $request->has('is_published') ? $request->boolean('is_published') : null);

        return back()->with(
            'success',
            ($updated->is_published ? 'Event published.' : 'Event unpublished.').$notifications->feedback($updated, $request->boolean('notify_mobile'), $request->input('notification_summary')),
        );
    }
}
