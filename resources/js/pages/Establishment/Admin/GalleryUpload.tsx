import { useState, type ChangeEvent } from 'react';

type Photo = { id: number; url: string };

export type GalleryDraft = {
    files: File[];
    removedIds: number[];
};

const photoLimit = 6;

export default function GalleryUpload({
    photos,
    draft,
    onChange,
}: {
    photos: Photo[];
    draft: GalleryDraft;
    onChange: (draft: GalleryDraft) => void;
}) {
    const [error, setError] = useState('');
    const total = photos.length - draft.removedIds.length + draft.files.length;
    const available = Math.max(0, photoLimit - total);

    const update = (next: GalleryDraft) => {
        setError('');
        onChange(next);
    };

    const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
        const selected = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        const tooLarge = selected.find((file) => file.size > 15 * 1024 * 1024);
        if (tooLarge) {
            setError(`${tooLarge.name} is larger than 15 MB.`);
            return;
        }
        if (selected.length > available) {
            setError(`You can add ${available} more gallery ${available === 1 ? 'photo' : 'photos'}.`);
            return;
        }
        update({ ...draft, files: [...draft.files, ...selected] });
    };

    return (
        <section className="mt-4 space-y-3" aria-label="Gallery photos">
            <label>
                <span className="font-semibold">Gallery photos</span>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={addFiles} disabled={available === 0} />
                <span className="text-xs" role="status">
                    {total} of {photoLimit} photos · Up to 15 MB each
                </span>
            </label>
            {error && <p role="alert">{error}</p>}

            {photos.length > 0 && (
                <div>
                    {draft.removedIds.length < photos.length && (
                        <button type="button" onClick={() => update({ ...draft, removedIds: photos.map((photo) => photo.id) })}>
                            Remove all existing photos
                        </button>
                    )}
                    <div className="photos">
                        {photos.map((photo, index) => {
                            const removed = draft.removedIds.includes(photo.id);
                            return (
                                <div key={photo.id} className="space-y-1">
                                    <img src={photo.url} alt={`Gallery photo ${index + 1}`} className={removed ? 'opacity-40' : undefined} />
                                    <button
                                        type="button"
                                        aria-label={`${removed ? 'Restore' : 'Remove'} gallery photo ${index + 1}`}
                                        disabled={removed && available === 0}
                                        onClick={() =>
                                            update({
                                                ...draft,
                                                removedIds: removed
                                                    ? draft.removedIds.filter((id) => id !== photo.id)
                                                    : [...draft.removedIds, photo.id],
                                            })
                                        }
                                    >
                                        {removed ? 'Restore' : 'Remove'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {draft.files.length > 0 && (
                <ul className="space-y-1" aria-label="New gallery photos">
                    {draft.files.map((file, index) => (
                        <li key={`${index}-${file.name}`} className="flex flex-wrap items-center gap-2">
                            <span className="min-w-0 wrap-anywhere">{file.name}</span>
                            <button
                                type="button"
                                aria-label={`Remove selected photo ${file.name}`}
                                onClick={() => update({ ...draft, files: draft.files.filter((_, position) => position !== index) })}
                            >
                                Remove
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
