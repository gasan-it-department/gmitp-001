<?php

namespace App\Core\Establishment\Actions;

use App\Core\Establishment\Dto\SaveEstablishmentDto;
use App\Core\Establishment\Models\Establishment;
use App\Core\Municipality\Models\Municipality;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\MediaLibrary\MediaCollections\Filesystem;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Throwable;

class ManageEstablishments
{
    private function listings(string $municipalId): Builder
    {
        return Establishment::query()->where('municipal_id', $municipalId);
    }

    public function paginate(string $municipalId, array $filters): LengthAwarePaginator
    {
        $query = $this->listings($municipalId)->with('media');
        if (isset($filters['search'])) {
            $query->whereLike('name', '%'.$filters['search'].'%');
        }
        foreach (['type', 'is_published'] as $filter) {
            if (isset($filters[$filter])) {
                $query->where($filter, $filters[$filter]);
            }
        }

        return $query->latest('updated_at')->orderByDesc('id')->paginate($filters['per_page'] ?? 20)->withQueryString();
    }

    public function find(string $municipalId, string $id): Establishment
    {
        return $this->listings($municipalId)->with('media')->findOrFail($id);
    }

    public function save(SaveEstablishmentDto $dto, ?string $id = null): Establishment
    {
        $added = [];
        try {
            return DB::transaction(function () use ($dto, $id, &$added) {
                $listing = $id === null ? new Establishment : $this->listings($dto->municipalId)->lockForUpdate()->findOrFail($id);
                $listing->municipal_id = $dto->municipalId;
                $listing->fill($dto->attributes);
                if (($listing->latitude === null) !== ($listing->longitude === null)) {
                    throw ValidationException::withMessages(['latitude' => 'Supply or clear both coordinates together.']);
                }

                $gallery = $listing->getMedia('gallery');
                $removed = $gallery->whereIn('id', $dto->removeGalleryIds);
                if ($removed->count() !== count($dto->removeGalleryIds)) {
                    throw ValidationException::withMessages(['remove_gallery_ids' => 'Choose photos from this listing’s gallery.']);
                }
                if ($gallery->count() - $removed->count() + count($dto->gallery) > 6) {
                    throw ValidationException::withMessages(['gallery' => 'A listing can have up to six gallery photos.']);
                }
                $this->validateListing($listing, $dto->cover !== null);

                $listing->save();
                if ($dto->cover) {
                    $removed = $removed->concat($listing->getMedia('cover'));
                    $added[] = $listing->addMedia($dto->cover)->toMediaCollection('cover');
                }
                foreach ($dto->gallery as $file) {
                    $added[] = $this->addGalleryPhoto($listing, $file);
                }
                foreach ($removed as $media) {
                    // Defer physical deletion so a rolled-back edit retains the old files.
                    $media->deleteQuietly();
                    DB::afterCommit(fn () => app(Filesystem::class)->removeAllFiles($media));
                }
                $listing->touch();

                return $listing->load('media');
            });
        } catch (Throwable $error) {
            foreach ($added as $media) {
                if (! Media::where('uuid', $media->uuid)->exists()) {
                    app(Filesystem::class)->removeAllFiles($media);
                }
            }
            throw $error;
        }
    }

    private function addGalleryPhoto(Establishment $listing, UploadedFile $file): Media
    {
        // Tourism's gallery allowance is 15 MiB; the library defaults to 10 MiB.
        $limit = config('media-library.max_file_size');
        try {
            config(['media-library.max_file_size' => max($limit, 15 * 1024 * 1024)]);

            return $listing->addMedia($file)->toMediaCollection('gallery');
        } finally {
            config(['media-library.max_file_size' => $limit]);
        }
    }

    private function validateListing(Establishment $listing, bool $newCover = false): void
    {
        $errors = [];
        if ($listing->is_published) {
            foreach (['description', 'barangay_name', 'address'] as $field) {
                if (blank($listing->$field)) {
                    $errors[$field] = 'This field is required for a published listing.';
                }
            }
            if (! $newCover && ! $listing->hasMedia('cover')) {
                $errors['cover'] = 'A cover photo is required to publish.';
            }
        }
        if (($listing->is_published || $listing->isDirty('barangay_name'))
            && filled($listing->barangay_name)
            && ! $this->hasActiveBarangay($listing)) {
            $errors['barangay_name'] = 'Select an active barangay in this municipality.';
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function hasActiveBarangay(Establishment $listing): bool
    {
        $psgcMunicipalityId = Municipality::query()->whereKey($listing->municipal_id)->value('psgc_municipal_id');

        return ctype_digit((string) $psgcMunicipalityId)
            && DB::table('psgc_barangays')
                ->where('municipality_id', $psgcMunicipalityId)
                ->where('name', $listing->barangay_name)
                ->whereNull('deleted_at')
                ->exists();
    }

    public function publish(string $municipalId, string $id, bool $published): Establishment
    {
        return DB::transaction(function () use ($municipalId, $id, $published) {
            $listing = $this->listings($municipalId)->lockForUpdate()->findOrFail($id);
            $listing->is_published = $published;
            if ($published) {
                $this->validateListing($listing);
            }
            $listing->save();

            return $listing->load('media');
        });
    }

    public function delete(string $municipalId, string $id): void
    {
        DB::transaction(fn () => $this->listings($municipalId)->lockForUpdate()->findOrFail($id)->delete());
    }
}
