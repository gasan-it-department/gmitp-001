<?php

namespace App\Shared\Aga;

use App\Core\Announcement\Models\Announcement;
use App\Core\Event\Models\Event;
use App\Shared\Aga\Dto\AgaNotificationDto;
use App\Shared\Aga\Jobs\SendAgaNotificationJob;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

abstract class NotifyPublishedItem
{
    protected const MODEL = Announcement::class;
    protected const KIND = 'announcement';

    public function feedback(Announcement|Event $item, bool $requested, ?string $summary): string
    {
        if (! $requested || ! $item->is_published || ! $item->becamePublished) {
            return '';
        }

        $options = AgaNotificationOptions::get();

        return $options['available']
            ? $this->dispatch($item, $summary, $options['schema'])
            : ' Mobile notifications are unavailable.';
    }

    public function send(string $id, string $municipalId, string $summary, string $schema, string $requestId): string
    {
        $item = static::MODEL::query()->where('municipal_id', $municipalId)->findOrFail($id);

        $options = AgaNotificationOptions::get();
        if (! $options['available']) {
            throw ValidationException::withMessages(['notification_summary' => 'Mobile notifications are unavailable.']);
        }

        if (! $item->is_published) {
            throw ValidationException::withMessages(['notification_summary' => 'Publish this '.static::KIND.' before sending a notification.']);
        }

        if ($schema !== $options['schema']) {
            throw ValidationException::withMessages(['notification_summary' => 'The notification audience changed. Reopen the dialog and review it before sending.']);
        }

        // Retain the confirmation briefly in the existing cache to catch repeat submissions.
        if (! Cache::add(static::KIND.'-notification:'.$id.':'.$requestId, true, now()->addHour())) {
            throw ValidationException::withMessages(['notification_summary' => 'This confirmation has already been submitted. Check the queue before sending again.']);
        }

        return $this->dispatch($item, $summary, $schema, manual: true);
    }

    private function dispatch(Announcement|Event $item, ?string $summary, string $schema, bool $manual = false): string
    {
        try {
            Bus::dispatch(new SendAgaNotificationJob(new AgaNotificationDto(
                title: app('current_municipality')->name.' - '.$item->title,
                message: filled($summary) ? trim($summary) : Str::limit(Str::squish(($item instanceof Event ? $item->description : $item->content)), 240, ''),
                audience: 'all',
                schema: $schema,
            )));
        } catch (Throwable) {
            Log::warning(static::KIND.' notification dispatch failed.', [static::KIND.'_id' => $item->id]);

            if ($manual) {
                throw ValidationException::withMessages(['notification_summary' => 'Notification dispatch could not be confirmed. Check the queue before sending again.']);
            }

            return ' Notification dispatch could not be confirmed.';
        }

        return $schema === 'test' ? ' Test notification queued.' : ' Notification queued for all AGA Mobile users.';
    }
}
