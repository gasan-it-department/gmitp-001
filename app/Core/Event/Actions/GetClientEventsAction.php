<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Models\Event;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class GetClientEventsAction
{
    public function execute(string $municipalId, int $perPage = 20): LengthAwarePaginator
    {
        return Event::query()
            ->with(['media', 'schedules'])
            ->where('municipal_id', $municipalId)
            ->where('is_published', true)
            ->withMax('schedules', 'starts_at')->orderByDesc('schedules_max_starts_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }
}
