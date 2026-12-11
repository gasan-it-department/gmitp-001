import { BarangaySelect } from '@/components/Shared/BarangaySelect';
import { usePermissions } from '@/Core/Hooks/Shared/usePermissions';
import AppLayout from '@/layouts/App/AppLayout';
import { Head, usePage } from '@inertiajs/react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { useState, type FormEvent } from 'react';
import './directory.css';
import GalleryUpload, { type GalleryDraft } from './GalleryUpload';

type Photo = { id: number; url: string };
const fields = {
    name: 'Name',
    owner_name: 'Owner name',
    contact_person: 'Contact person',
    description: 'Description',
    barangay_name: 'Barangay',
    address: 'Address or directions',
    latitude: 'Latitude',
    longitude: 'Longitude',
    contact_number: 'Contact number',
    landline: 'Landline',
    contact_email: 'Contact email',
    website_url: 'Website',
    facebook_url: 'Facebook page',
    booking_url: 'Booking link',
};
type Field = keyof typeof fields;
type Listing = Record<Field, string | null> & {
    id: string;
    type: string;
    is_published: boolean;
    cover: Photo | null;
    gallery: Photo[];
    meta: { amenities?: string[]; overnight?: Record<string, string>; day_use?: Record<string, string | number> } | null;
};
type Mode = { kind: 'create' } | { kind: 'view' | 'edit' | 'publish' | 'delete'; row: Listing };
const endpoint = '/api/establishments';
const detailFields = { overnight: ['check_in_time', 'check_out_time'], day_use: ['opening_time', 'closing_time', 'entrance_fee'] } as const;
const emptyGallery: GalleryDraft = { files: [], removedIds: [] };

export default function Index() {
    const { currentMunicipality: town } = usePage<{
        currentMunicipality: { slug: string; name: string; psgc_municipal_id?: string | number | null };
    }>().props;
    const { can } = usePermissions();
    const [barangayName, setBarangayName] = useState('');
    const [gallery, setGallery] = useState(emptyGallery);
    const [mode, setMode] = useState<Mode | null>(null),
        [busy, setBusy] = useState(false),
        [error, setError] = useState(''),
        [notice, setNotice] = useState('');
    const [search, setSearch] = useState(''),
        [type, setType] = useState(''),
        [status, setStatus] = useState(''),
        [page, setPage] = useState(1);
    const headers = { 'X-Municipality-Slug': town.slug, Accept: 'application/json' };
    const query = useQuery({
        queryKey: ['establishment-directory', town.slug, search, type, status, page],
        queryFn: async ({ signal }) =>
            (
                await axios.get<{ data: Listing[]; meta: { total: number; last_page: number } }>(endpoint, {
                    headers,
                    signal,
                    params: { search: search || undefined, type: type || undefined, is_published: status || undefined, page },
                })
            ).data,
    });
    const open = (value: Mode | null) => {
        setError('');
        setNotice('');
        setBarangayName(value && 'row' in value ? (value.row.barangay_name ?? '') : '');
        setGallery(emptyGallery);
        setMode(value);
        window.scrollTo(0, 0);
    };
    const row = mode && 'row' in mode ? mode.row : null;
    const mutate = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!mode || busy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setError('');
        try {
            let message = '';
            if (mode.kind === 'delete') {
                await axios.delete(endpoint + '/' + row!.id, { headers });
                message = 'Listing deleted.';
            } else if (mode.kind === 'publish') {
                await axios.patch(endpoint + '/' + row!.id + '/publish', { is_published: !row!.is_published }, { headers });
                message = row!.is_published ? 'Listing unpublished.' : 'Listing published.';
            } else {
                data.set('barangay_name', barangayName);
                const cover = data.get('cover');
                if (!(cover instanceof File) || cover.size === 0) data.delete('cover');
                gallery.files.forEach((file) => data.append('gallery[]', file));
                gallery.removedIds.forEach((id) => data.append('remove_gallery_ids[]', String(id)));
                const amenities = String(data.get('amenities') || '')
                    .split(',')
                    .map((a) => a.trim())
                    .filter(Boolean);
                data.delete('amenities');
                amenities.forEach((a) => data.append('meta[amenities][]', a));
                for (const [key, value] of Array.from(data.entries())) if (key.startsWith('meta[') && value === '') data.delete(key);
                if (!Array.from(data.keys()).some((k) => k.startsWith('meta['))) data.set('meta', '');
                if (mode.kind === 'edit') data.set('_method', 'PATCH');
                await axios.post(mode.kind === 'edit' ? endpoint + '/' + row!.id : endpoint, data, { headers });
                message = mode.kind === 'edit' ? 'Changes saved.' : 'Draft created.';
            }
            setMode(null);
            setGallery(emptyGallery);
            setNotice(message);
            if (mode.kind === 'delete' && query.data?.data.length === 1 && page > 1) setPage(page - 1);
            else await query.refetch();
        } catch (err) {
            const response = axios.isAxiosError(err) ? err.response : undefined;
            const body = response?.data;
            if (response?.status === 413) {
                setError('This upload exceeds the server’s size limit. Try smaller photos.');
            } else {
                setError(body?.errors ? Object.values(body.errors).flat().join(' ') : body?.message || 'Unable to save. Please try again.');
            }
        } finally {
            setBusy(false);
        }
    };
    const field = (k: Field) => (
        <label key={k} className={k === 'description' ? 'col-span-full' : undefined}>
            {fields[k]}
            {k === 'name' ? ' *' : ''}
            {k === 'description' || k === 'address' ? (
                <textarea
                    name={k}
                    defaultValue={row?.[k] ?? ''}
                    placeholder={
                        k === 'description' ? 'Leave blank to generate a public description from the listing name, type, and location.' : undefined
                    }
                />
            ) : (
                <input
                    name={k}
                    defaultValue={row?.[k] ?? ''}
                    required={k === 'name'}
                    type={k === 'contact_email' ? 'email' : k.endsWith('_url') ? 'url' : ['latitude', 'longitude'].includes(k) ? 'number' : 'text'}
                    step="any"
                />
            )}
        </label>
    );
    const state = (r: Listing) => <span className={'publication ' + (r.is_published ? 'live' : '')}>{r.is_published ? 'Published' : 'Draft'}</span>;
    return (
        <AppLayout>
            <Head title="Establishments" />
            <main className="est-directory">
                {mode && (
                    <button disabled={busy} onClick={() => open(null)}>
                        ← All establishments
                    </button>
                )}
                <header>
                    <div>
                        <small>{town.name} / Establishments</small>
                        <h1>
                            {!mode
                                ? 'Establishments'
                                : mode.kind === 'create'
                                  ? 'New establishment'
                                  : mode.kind === 'edit'
                                    ? 'Edit establishment'
                                    : row?.name}
                        </h1>
                        {!mode && <p className="heading-description">Manage hotel and resort listings for {town.name}.</p>}
                    </div>
                    {!mode && can('establishment.manage') && (
                        <button className="primary" onClick={() => open({ kind: 'create' })}>
                            + Add establishment
                        </button>
                    )}
                </header>
                {notice && <p role="status">{notice}</p>}
                {error && <p role="alert">{error}</p>}
                {!mode && (
                    <>
                        <nav className="status-tiles" aria-label="Filter listings by publication status">
                            {(
                                [
                                    ['', 'All listings'],
                                    ['0', 'Drafts'],
                                    ['1', 'Published'],
                                ] as const
                            ).map(([value, label]) => (
                                <button
                                    key={label}
                                    aria-pressed={status === value}
                                    onClick={() => {
                                        setStatus(value);
                                        setPage(1);
                                    }}
                                >
                                    {label}
                                </button>
                            ))}
                        </nav>
                        <section className="filters" aria-label="Search establishments">
                            <h2>Search establishments</h2>
                            <input
                                aria-label="Search establishments"
                                placeholder="Search by name"
                                value={search}
                                onChange={(e) => {
                                    setPage(1);
                                    setSearch(e.target.value);
                                }}
                            />
                            <select
                                aria-label="Filter by type"
                                value={type}
                                onChange={(e) => {
                                    setPage(1);
                                    setType(e.target.value);
                                }}
                            >
                                <option value="">All types</option>
                                <option value="hotel">Hotel</option>
                                <option value="resort">Resort</option>
                            </select>
                        </section>
                        {query.isLoading ? (
                            <p role="status">Loading listings…</p>
                        ) : query.isError ? (
                            <p role="alert">
                                Couldn’t load listings. <button onClick={() => query.refetch()}>Retry</button>
                            </p>
                        ) : !query.data?.data.length ? (
                            <p>No establishments found.</p>
                        ) : (
                            <>
                                <div className="desktop-list">
                                    <table>
                                        <thead>
                                            <tr>
                                                {['Establishment', 'Type', 'Barangay', 'Status', ''].map((h) => (
                                                    <th key={h}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {query.data.data.map((r) => (
                                                <tr key={r.id} className="listing-entry">
                                                    <td>{r.name}</td>
                                                    <td className="capitalize">{r.type}</td>
                                                    <td>{r.barangay_name || '—'}</td>
                                                    <td>{state(r)}</td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="listing-link"
                                                            aria-label={`View ${r.name}`}
                                                            onClick={() => open({ kind: 'view', row: r })}
                                                        >
                                                            View
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="mobile-list">
                                    {query.data.data.map((r) => (
                                        <article key={r.id} className="listing-entry">
                                            {state(r)}
                                            <h2>{r.name}</h2>
                                            <p className="capitalize">{[r.type, r.barangay_name].filter(Boolean).join(' · ')}</p>
                                            <button
                                                type="button"
                                                className="listing-link"
                                                aria-label={`View ${r.name}`}
                                                onClick={() => open({ kind: 'view', row: r })}
                                            >
                                                View listing
                                            </button>
                                        </article>
                                    ))}
                                </div>
                                <footer>
                                    <span>
                                        {query.data.meta.total} listings · Page {page} of {query.data.meta.last_page}
                                    </span>
                                    <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                                        Previous
                                    </button>
                                    <button disabled={page >= query.data.meta.last_page} onClick={() => setPage(page + 1)}>
                                        Next
                                    </button>
                                </footer>
                            </>
                        )}
                    </>
                )}
                {mode?.kind === 'view' && row && (
                    <section className="panel">
                        {state(row)} <span className="capitalize">{row.type}</span>
                        <dl>
                            {(Object.keys(fields) as Field[])
                                .filter((k) => k !== 'name' && row[k])
                                .map((k) => (
                                    <div key={k}>
                                        <dt>{fields[k]}</dt>
                                        <dd>{row[k]}</dd>
                                    </div>
                                ))}
                            {row.meta?.amenities?.length ? (
                                <div>
                                    <dt>Amenities</dt>
                                    <dd>{row.meta.amenities.join(', ')}</dd>
                                </div>
                            ) : null}
                            {Object.entries({ ...row.meta?.overnight, ...row.meta?.day_use }).map(([k, v]) => (
                                <div key={k}>
                                    <dt>{k.replaceAll('_', ' ')}</dt>
                                    <dd>{v}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="photos">
                            {[row.cover, ...row.gallery].map(
                                (p) => p && <img key={p.id} src={p.url} alt={p.id === row.cover?.id ? 'Cover' : 'Gallery photo'} />,
                            )}
                        </div>
                        <footer>
                            {can('establishment.manage') && <button onClick={() => open({ kind: 'edit', row })}>Edit listing</button>}
                            {can('establishment.publish') && (
                                <button className="primary" onClick={() => open({ kind: 'publish', row })}>
                                    {row.is_published ? 'Unpublish' : 'Publish'}
                                </button>
                            )}
                            {can('establishment.delete') && <button onClick={() => open({ kind: 'delete', row })}>Delete</button>}
                        </footer>
                    </section>
                )}
                {(mode?.kind === 'publish' || mode?.kind === 'delete') && row && (
                    <form className="panel" onSubmit={mutate}>
                        <h2>
                            {mode.kind === 'delete'
                                ? 'Delete this listing?'
                                : row.is_published
                                  ? 'Move this listing back to drafts?'
                                  : 'Publish this listing?'}
                        </h2>
                        <p>
                            {mode.kind === 'delete'
                                ? 'This removes the listing from the directory.'
                                : row.is_published
                                  ? 'Staff can continue editing the draft.'
                                  : 'Publishing requires a barangay and address. The directory can generate a description and show an illustration when photos are unavailable.'}
                        </p>
                        <footer>
                            <button disabled={busy} type="button" onClick={() => open({ kind: 'view', row })}>
                                Cancel
                            </button>
                            <button disabled={busy} className="primary">
                                {busy ? 'Saving…' : mode.kind === 'delete' ? 'Delete listing' : row.is_published ? 'Unpublish' : 'Publish'}
                            </button>
                        </footer>
                    </form>
                )}
                {(mode?.kind === 'create' || mode?.kind === 'edit') && (
                    <form className="panel" onSubmit={mutate}>
                        <fieldset disabled={busy}>
                            <legend>Business information</legend>
                            <div className="grid-fields">
                                {field('name')}
                                <label>
                                    Type
                                    <select name="type" defaultValue={row?.type ?? 'hotel'}>
                                        <option value="hotel">Hotel</option>
                                        <option value="resort">Resort</option>
                                    </select>
                                </label>
                                {field('description')}
                            </div>
                            <h2>Staff records</h2>
                            <p className="text-sm">Both names are optional and visible only to municipal staff.</p>
                            <div className="grid-fields">
                                {field('owner_name')}
                                {field('contact_person')}
                            </div>
                            <h2>Location</h2>
                            <div className="grid-fields">
                                <div>
                                    <BarangaySelect
                                        municipalityId={String(town.psgc_municipal_id ?? '')}
                                        value={barangayName}
                                        onChange={({ name }) => setBarangayName(name)}
                                        useNameAsValue
                                        emptyOptionLabel="Select barangay"
                                        disabled={busy}
                                    />
                                    {!town.psgc_municipal_id && (
                                        <p className="mt-1 text-sm">The municipality needs a PSGC record before you can select a barangay.</p>
                                    )}
                                </div>
                                {(['address', 'latitude', 'longitude'] as const).map(field)}
                            </div>
                            <h2>Public contact details</h2>
                            <div className="grid-fields">
                                {(['contact_number', 'landline', 'contact_email', 'website_url', 'facebook_url', 'booking_url'] as Field[]).map(
                                    field,
                                )}
                            </div>
                            <h2>Visitor details</h2>
                            <div className="grid-fields">
                                <label>
                                    Amenities (comma-separated)
                                    <input name="amenities" defaultValue={row?.meta?.amenities?.join(', ')} />
                                </label>
                                {(Object.keys(detailFields) as (keyof typeof detailFields)[]).flatMap((group) =>
                                    detailFields[group].map((k) => (
                                        <label key={k}>
                                            {k.replaceAll('_', ' ')}
                                            <input
                                                type={k === 'entrance_fee' ? 'number' : 'time'}
                                                step={k === 'entrance_fee' ? '0.01' : undefined}
                                                min={k === 'entrance_fee' ? 0 : undefined}
                                                name={'meta[' + group + '][' + k + ']'}
                                                defaultValue={row?.meta?.[group]?.[k] ?? ''}
                                            />
                                        </label>
                                    )),
                                )}
                            </div>
                            <h2>Photos</h2>
                            <label className="mt-3">
                                {row?.cover ? 'Replace cover' : 'Cover photo (optional)'} · 5 MB
                                <input type="file" name="cover" accept="image/jpeg,image/png,image/webp" />
                            </label>
                            <GalleryUpload photos={row?.gallery ?? []} draft={gallery} onChange={setGallery} />
                            <footer>
                                <button type="button" onClick={() => open(row ? { kind: 'view', row } : null)}>
                                    Cancel
                                </button>
                                <button className="primary">{busy ? 'Saving…' : row ? 'Save changes' : 'Save draft'}</button>
                            </footer>
                        </fieldset>
                    </form>
                )}
            </main>
        </AppLayout>
    );
}
