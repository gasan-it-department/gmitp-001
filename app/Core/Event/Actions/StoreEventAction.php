<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Dto\StoreEventDto;
use App\Core\Event\Models\Event;
use App\Shared\IdGenerator\Contracts\IdGeneratorInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class StoreEventAction
{
    public function __construct(
        private IdGeneratorInterface $idGenerator,
    ) {}

    public function execute(StoreEventDto $dto): Event
    {
        return DB::transaction(function () use ($dto) {
            $rows = $dto->schedules ?? [['starts_at' => $dto->startDatetime, 'ends_at' => $dto->endDatetime, 'is_all_day' => false]];
            $event = Event::create([
                'id' => $this->idGenerator->generate(),
                'municipal_id' => $dto->municipalId,
                'title' => $dto->title,
                'description' => $dto->description,
                'type' => $dto->type,
                'start_datetime' => $rows[0]['starts_at'],
                'end_datetime' => $rows[0]['ends_at'],
                'location_name' => $dto->locationName,
                'is_published' => $dto->isPublished,
            ]);

            $event->schedules()->createMany($rows);
            if ($dto->eventBanner instanceof UploadedFile) {
                $event
                    ->addMedia($dto->eventBanner)
                    ->usingFileName($dto->eventBanner->getClientOriginalName())
                    ->toMediaCollection('event_banner');
            }

            $result = $event->fresh(['media']);
            $result->becamePublished = $result->is_published;

            return $result;
        }, attempts: 3);
    }
}
