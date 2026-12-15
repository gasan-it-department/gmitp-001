<?php

namespace App\External\Api\Resources\Event;

use App\Core\Event\Services\EventScheduleResolver;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EventBaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'type' => [
                'value' => $this->type->value,
                'label' => $this->type->label(),
            ],
            'is_published' => (bool) $this->is_published,
            ...EventScheduleResolver::resolve($this->resource),
            'location_name' => $this->location_name,
            'created_at' => $this->created_at?->format('M d, Y g:i A'),
            'created_at_iso' => $this->created_at?->toAtomString(),
            'updated_at_iso' => $this->updated_at?->toAtomString(),
        ];
    }
}
