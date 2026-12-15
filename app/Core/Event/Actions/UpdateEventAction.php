<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Dto\UpdateEventDto;
use App\Core\Event\Models\Event;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UpdateEventAction
{
    public function execute(string $id, UpdateEventDto $dto): Event
    {
        return DB::transaction(function () use ($id, $dto) {
            $event = Event::query()
                ->where('municipal_id', $dto->municipalId)
                ->whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            $payload = array_filter([
                'title' => $dto->title,
                'description' => $dto->description,
                'type' => $dto->type,
                'start_datetime' => $dto->startDatetime,
                'is_published' => $dto->isPublished,
            ], fn ($v) => ! is_null($v));

            if ($dto->endDatetimeProvided) {
                $payload['end_datetime'] = $dto->endDatetime;
            }

            if ($dto->locationNameProvided) {
                $payload['location_name'] = $dto->locationName;
            }

            $rows = $dto->schedules;
            if ($rows === null && ($dto->startDatetime || $dto->endDatetimeProvided)) {
                if ($event->schedules->count() > 1 || $event->schedules->first()?->is_all_day) {
                    throw ValidationException::withMessages(['schedules' => 'Edit the full schedule for this event.']);
                }
                $start = $dto->startDatetime ?? $event->start_datetime;
                $end = $dto->endDatetimeProvided ? $dto->endDatetime : $event->end_datetime;
                if (! $start || ($end && $start->gte($end))) {
                    throw ValidationException::withMessages(['end_datetime' => 'End must follow start.']);
                }
                $rows = [['starts_at' => $start->toDateTimeString(), 'ends_at' => $end?->toDateTimeString(), 'is_all_day' => false]];
            }
            if ($rows !== null) {
                $payload['start_datetime'] = $rows[0]['starts_at'];
                $payload['end_datetime'] = $rows[0]['ends_at'];
                $before = $event->schedules->map(fn ($s) => ['starts_at' => $s->starts_at->toDateTimeString(), 'ends_at' => $s->ends_at?->toDateTimeString(), 'is_all_day' => $s->is_all_day])->all();
                if ($before !== $rows) {
                    $event->schedules()->delete();
                    $event->schedules()->createMany($rows);
                    $event->touch();
                    activity('event')->performedOn($event)->withProperties(['old' => ['schedules' => $before], 'attributes' => ['schedules' => $rows]])->log('Schedule updated');
                }
            }

            if (! empty($payload)) {
                $event->update($payload);
            }

            if ($dto->eventBanner instanceof UploadedFile) {
                $event->clearMediaCollection('event_banner');

                $event
                    ->addMedia($dto->eventBanner)
                    ->usingFileName($dto->eventBanner->getClientOriginalName())
                    ->toMediaCollection('event_banner');
            }

            $result = $event->fresh(['media']);
            $result->becamePublished = $event->wasChanged('is_published') && $result->is_published;

            return $result;
        }, attempts: 3);
    }
}
