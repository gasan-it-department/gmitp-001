<?php

namespace App\External\Web\Controllers\Establishment;

use App\Core\Establishment\Enums\EstablishmentType;
use App\Core\Establishment\Models\Establishment;
use App\External\Api\Resources\EstablishmentResource;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PublicEstablishmentController
{
    private function published(): Builder
    {
        return Establishment::publishedForMunicipality(app('municipal_id'))->with('media');
    }

    public function index(Request $request): Response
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

        return Inertia::render('Establishment/Public/Directory', [
            'listings' => EstablishmentResource::collection($query->orderBy('name')->orderBy('id')->paginate(12)->withQueryString()),
            'filters' => $request->only('type', 'search'),
        ]);
    }

    public function show(string $municipality, string $id): Response
    {
        return Inertia::render('Establishment/Public/Directory', [
            'listing' => (new EstablishmentResource($this->published()->findOrFail($id)))->resolve(),
        ]);
    }
}
