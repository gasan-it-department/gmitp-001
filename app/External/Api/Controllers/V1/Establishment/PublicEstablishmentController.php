<?php

namespace App\External\Api\Controllers\V1\Establishment;

use App\Core\Establishment\Enums\EstablishmentType;
use App\Core\Establishment\Models\Establishment;
use App\External\Api\Resources\EstablishmentResource;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;


class PublicEstablishmentController
{
    private function published(): Builder
    {
        return Establishment::publishedForMunicipality(app('municipal_id'))->with('media');
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'type' => ['nullable', Rule::enum(EstablishmentType::class)],
            'search' => ['nullable', 'string', 'max:255'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $query = $this->published();
        if (isset($filters['type'])) {
            $query->where('type', $filters['type']);
        }
        if (isset($filters['search'])) {
            $query->whereLike('name', '%'.$filters['search'].'%');
        }

        return EstablishmentResource::collection($query->orderBy('name')->orderBy('id')->paginate(12)->withQueryString());
    }

    public function show(string $id): EstablishmentResource
    {
        return new EstablishmentResource($this->published()->findOrFail($id));
    }
}
