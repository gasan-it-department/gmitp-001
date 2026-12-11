<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Models\Event;
use Illuminate\Support\Facades\DB;

class TogglePublishEventAction
{
    public function execute(string $id, string $municipalId, ?bool $published = null): Event
    {
        return DB::transaction(function () use ($id, $municipalId, $published) {
            $event = Event::query()
                ->where('municipal_id', $municipalId)
                ->whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            $event->update([
                'is_published' => $published ?? ! $event->is_published,
            ]);

            $result = $event->fresh();
            $result->becamePublished = $event->wasChanged('is_published') && $result->is_published;

            return $result;
        }, attempts: 3);
    }
}
