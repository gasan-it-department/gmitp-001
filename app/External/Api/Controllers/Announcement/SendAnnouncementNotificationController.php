<?php

namespace App\External\Api\Controllers\Announcement;

use App\Core\Announcement\Actions\NotifyPublishedAnnouncement;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SendAnnouncementNotificationController extends Controller
{
    public function __invoke(Request $request, NotifyPublishedAnnouncement $notifications, string $announcement): RedirectResponse
    {
        $validated = $request->validate([
            'notification_summary' => ['required', 'string', 'max:240'],
            'schema' => ['required', Rule::in(['test', 'app_main_schema'])],
            'request_id' => ['required', 'uuid'],
        ]);

        $message = $notifications->send(
            $announcement,
            app('municipal_id'),
            $validated['notification_summary'],
            $validated['schema'],
            $validated['request_id'],
        );

        return back()->with('success', trim($message));
    }
}
