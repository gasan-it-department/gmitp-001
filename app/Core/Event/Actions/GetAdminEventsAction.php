<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Dto\AdminEventFiltersDto;
use App\Core\Event\Models\Event;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class GetAdminEventsAction
{
    public function execute(string $municipalId, AdminEventFiltersDto $filters): LengthAwarePaginator
    {
        $now = CarbonImmutable::now(config('app.timezone'));

        $summary = \Illuminate\Support\Facades\DB::table('event_schedules')
            ->selectRaw('event_id, min(starts_at) as first_start, max(coalesce(ends_at, starts_at)) as last_end')
            ->selectRaw('min(case when starts_at <= ? and ends_at >= ? then ends_at end) as active_end', [$now, $now])
            ->selectRaw('min(case when starts_at > ? then starts_at end) as next_start', [$now])
            ->groupBy('event_id');
        $query = Event::query()->select('events.*')->joinSub($summary, 'agenda', 'agenda.event_id', '=', 'events.id')
            ->with(['media', 'schedules'])
            ->where('municipal_id', $municipalId)
            ->when($filters->search, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query
                        ->whereLike('title', "%{$search}%", caseSensitive: false)
                        ->orWhereLike('location_name', "%{$search}%", caseSensitive: false);
                });
            })
            ->when($filters->type, fn (Builder $query) => $query->where('type', $filters->type->value))
            ->when($filters->publication, fn (Builder $query, string $publication) => $query->where(
                'is_published',
                $publication === AdminEventFiltersDto::PUBLICATION_PUBLISHED,
            ))
            ->when($filters->dateFrom || $filters->dateTo, fn ($q) => $q->whereHas('schedules', fn ($dates) => $dates
                ->when($filters->dateFrom, fn ($d, $date) => $d->whereRaw('coalesce(ends_at,starts_at) >= ?', [$date.' 00:00:00']))
                ->when($filters->dateTo, fn ($d, $date) => $d->where('starts_at', '<=', $date.' 23:59:59'))));
        match ($filters->schedule) {
            AdminEventFiltersDto::SCHEDULE_ONGOING => $query->whereNotNull('active_end'),
            AdminEventFiltersDto::SCHEDULE_UPCOMING => $query->whereNull('active_end')->whereNotNull('next_start'),
            AdminEventFiltersDto::SCHEDULE_PAST => $query->whereNull('active_end')->whereNull('next_start'),
            default => null,
        };
        match ($filters->sort) {
            AdminEventFiltersDto::SORT_START_ASC => $query->orderBy('first_start'),
            AdminEventFiltersDto::SORT_START_DESC => $query->orderByDesc('first_start'),
            AdminEventFiltersDto::SORT_UPDATED_DESC => $query->orderByDesc('updated_at'),
            default => $query->orderByRaw('case when active_end is not null then 0 when next_start is not null then 1 else 2 end')
                ->orderByRaw('coalesce(active_end,next_start) asc')->orderByDesc('last_end'),
        };

        return $query->orderBy('events.id')->paginate(AdminEventFiltersDto::PER_PAGE)->withQueryString();
    }
}
