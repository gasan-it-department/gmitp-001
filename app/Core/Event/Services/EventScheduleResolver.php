<?php

namespace App\Core\Event\Services;

use App\Core\Event\Models\Event;

final class EventScheduleResolver
{
    public static function resolve(Event $event): array
    {
        $now = now('Asia/Manila')->startOfSecond();
        $schedules = $event->schedules->values();
        $active = $schedules->last(fn ($s) => $s->starts_at <= $now && $s->ends_at && $s->ends_at->gte($now));
        $next = $schedules->first(fn ($s) => $s->starts_at > $now);
        $current = $active ?? $next ?? $schedules->last();
        $start = $current?->starts_at ?? $event->start_datetime;
        $end = $current ? $current->ends_at : $event->end_datetime;

        return [
            'schedules' => $schedules->map->details()->all(),
            'schedule_index' => $current ? $schedules->search($current) : 0,
            'schedule_status' => $active ? 'ongoing' : ($next ? 'upcoming' : 'past'),
            'start_datetime' => $start?->format('M d, Y g:i A'),
            'end_datetime' => $end?->format('M d, Y g:i A'),
            'start_datetime_iso' => $start?->toAtomString(),
            'end_datetime_iso' => $end?->toAtomString(),
        ];
    }
}
