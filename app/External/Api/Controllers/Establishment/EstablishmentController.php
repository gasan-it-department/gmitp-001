<?php

namespace App\External\Api\Controllers\Establishment;

use App\Core\Establishment\Actions\ManageEstablishments;
use App\Core\Establishment\Dto\SaveEstablishmentDto;
use App\Core\Establishment\Enums\EstablishmentType;
use App\External\Api\Request\Establishment\SaveEstablishmentRequest;
use App\External\Api\Resources\EstablishmentResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class EstablishmentController
{
    public function __construct(private ManageEstablishments $listings) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'type' => [Rule::enum(EstablishmentType::class)],
            'is_published' => ['boolean'],
            'page' => ['integer', 'min:1'],
            'per_page' => ['integer', 'between:1,100'],
        ]);

        return EstablishmentResource::collection($this->listings->paginate(app('municipal_id'), $filters));
    }

    public function show(string $id): EstablishmentResource
    {
        return new EstablishmentResource($this->listings->find(app('municipal_id'), $id));
    }

    public function save(SaveEstablishmentRequest $request, ?string $id = null): EstablishmentResource
    {
        $dto = SaveEstablishmentDto::fromValidated(app('municipal_id'), $request->validated());

        return new EstablishmentResource($this->listings->save($dto, $id));
    }

    public function publish(Request $request, string $id): EstablishmentResource
    {
        $request->validate(['is_published' => ['required', 'boolean'], 'municipal_id' => ['missing']]);

        return new EstablishmentResource($this->listings->publish(app('municipal_id'), $id, $request->boolean('is_published')));
    }

    public function destroy(string $id): Response
    {
        $this->listings->delete(app('municipal_id'), $id);

        return response()->noContent();
    }
}
