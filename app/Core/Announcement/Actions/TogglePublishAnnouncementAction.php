<?php

namespace App\Core\Announcement\Actions;

use App\Core\Announcement\Models\Announcement;
use Illuminate\Support\Facades\DB;

class TogglePublishAnnouncementAction
{
    public function execute(string $id, string $municipalId, ?bool $published = null): Announcement
    {
        return DB::transaction(function () use ($id, $municipalId, $published) {
            $announcement = Announcement::query()
                ->where('municipal_id', $municipalId)
                ->whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            $announcement->update([
                'is_published' => $published ?? ! $announcement->is_published,
            ]);

            $result = $announcement->fresh();
            $result->becamePublished = $announcement->wasChanged('is_published') && $result->is_published;

            return $result;
        }, attempts: 3);
    }
}
