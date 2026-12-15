import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/App/AppLayout';
import { cn } from '@/lib/utils';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, ExternalLink, EyeOff, Globe, Layers, MapPin, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CemeteryWorkspaceHeading } from '../Admin/Components/CemeteryWorkspaceHeading';
import type { WalkingGraph } from '../Admin/Maps/walking-network';
import { hasLocatorMap, LocationText } from './LocatorDetails';
import LocatorMap, { type Background, type Place } from './LocatorMap';

type Row = { id: string; preview: Place };
type Image = { id: string; name: string; category: string; public_locator: boolean; active: boolean };
type ReviewRecordsProps = { rows: Row[]; q: string; more: boolean; publishedImages: Background[]; previewWalking: WalkingGraph | null };
type Props = ReviewRecordsProps & {
    visible: boolean;
    summary: { total: number; mapped: number };
    images: Image[];
    municipality: string;
    site: string;
    siteName: string;
};

const panel = 'min-w-0 rounded-xl border border-[#dce2da] bg-white';
const primary = 'bg-[#1c5b50] text-white hover:bg-[#16473e]';
const muted = 'text-[#52665c]';

export default function LocatorReview({ visible, summary, images, municipality, site, siteName, ...records }: Props) {
    const base = `/${municipality}/cemetery/admin/sites/${site}`;
    const reviewUrl = base + '/locator-review';
    const mapUrl = base + '/map';
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
    const VisibilityIcon = visible ? Globe : EyeOff;
    const stats = [
        { label: visible ? 'Searchable records' : 'Eligible records', value: summary.total },
        { label: 'With a plot pin', value: summary.mapped },
        { label: 'Without an exact pin', value: summary.total - summary.mapped },
    ];

    const changeVisibility = (publish: boolean, image?: Image) => {
        if (busy) return;
        setNotice(null);
        router.visit(image ? `${reviewUrl}/images/${image.id}` : reviewUrl, {
            method: image ? 'patch' : publish ? 'post' : 'delete',
            data: image ? { publish } : {},
            preserveScroll: true,
            preserveState: true,
            onStart: () => setBusy(true),
            onSuccess: () =>
                setNotice({
                    text: image
                        ? publish
                            ? `${image.name} is selected for the public map.`
                            : `${image.name} was removed from the public map.`
                        : publish
                          ? 'This cemetery is now visible in the public locator.'
                          : 'This cemetery is now hidden from the public locator.',
                }),
            onError: () => setNotice({ text: 'The change could not be saved. Please try again.', error: true }),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <AppLayout>
            <Head title="Review public locator" />
            <div className="cemetery-workspace">
                <div className="mx-auto max-w-screen-2xl space-y-4 sm:space-y-6">
                    <Link href={mapUrl} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#1c5b50] hover:underline">
                        <ArrowLeft size={16} aria-hidden="true" /> Back to admin map
                    </Link>
                    <CemeteryWorkspaceHeading area="Public locator" title="Review public locator" description={siteName}>
                        {visible && (
                            <Button asChild variant="outline" className="min-h-11">
                                <a href={`/${municipality}/cemetery/locator`} target="_blank" rel="noreferrer">
                                    Open citizen locator <ExternalLink aria-hidden="true" />
                                </a>
                            </Button>
                        )}
                    </CemeteryWorkspaceHeading>

                    <section aria-labelledby="locator-visibility-heading" className={cn(panel, 'space-y-4 p-4 sm:p-5')}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex min-w-0 flex-1 basis-56 gap-3">
                                <div
                                    className={cn(
                                        'flex size-10 shrink-0 items-center justify-center rounded-lg',
                                        visible ? 'bg-[#e8f1ec] text-[#1c5b50]' : 'bg-slate-100 text-slate-600',
                                    )}
                                >
                                    <VisibilityIcon size={20} aria-hidden="true" />
                                </div>
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <h2 id="locator-visibility-heading" className="font-semibold">
                                            Public visibility
                                        </h2>
                                        <span
                                            role="status"
                                            className={cn(
                                                'rounded-full px-2.5 py-1 text-xs font-semibold',
                                                visible ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700',
                                            )}
                                        >
                                            {visible ? 'Published' : 'Hidden from public'}
                                        </span>
                                    </div>
                                    <p className={cn('text-sm', muted)}>
                                        {visible
                                            ? 'Citizens can search verified active burials. Saved changes appear without publishing again.'
                                            : 'Citizens cannot see this cemetery in public search. Staff can still preview records and the map below.'}
                                    </p>
                                </div>
                            </div>
                            <ConfirmChangeButton
                                label={visible ? 'Unpublish locator' : 'Publish locator'}
                                title={visible ? 'Unpublish this cemetery?' : 'Publish this cemetery?'}
                                description={
                                    visible
                                        ? 'This removes this cemetery from public name search and hides its public map images. Staff access and saved locations stay unchanged.'
                                        : `Make ${siteName} visible in the public locator. All ${summary.total.toLocaleString()} eligible burial records will be searchable, even those without a plot pin.`
                                }
                                removing={visible}
                                busy={busy}
                                onConfirm={() => changeVisibility(!visible)}
                            />
                        </div>
                        <dl className="grid gap-2 sm:grid-cols-3">
                            {stats.map(({ label, value }) => (
                                <div
                                    key={label}
                                    className="flex items-center justify-between gap-3 rounded-lg border border-[#e5ebe5] bg-[#fafbf7] px-3 py-2.5 sm:flex-col sm:items-start sm:gap-1"
                                >
                                    <dt className={cn('text-xs font-medium', muted)}>{label}</dt>
                                    <dd className="text-lg font-semibold tabular-nums sm:text-2xl">{value.toLocaleString()}</dd>
                                </div>
                            ))}
                        </dl>
                        <p className={cn('text-xs', muted)}>
                            Counts are per burial record. A shared lot or apartment pin can serve more than one record.
                        </p>
                    </section>

                    {notice && (
                        <p
                            role={notice.error ? 'alert' : 'status'}
                            className={cn(
                                'rounded-lg border px-4 py-3 text-sm',
                                notice.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800',
                            )}
                        >
                            {notice.text}
                        </p>
                    )}

                    <Tabs defaultValue="records" className="min-w-0 gap-4">
                        <TabsList
                            aria-label="Locator review tools"
                            className="grid h-auto w-full grid-cols-2 gap-1 border border-[#dce2da] bg-white sm:w-fit"
                        >
                            <TabsTrigger
                                value="records"
                                className="min-h-11 whitespace-normal data-[state=active]:bg-[#e8f1ec] data-[state=active]:text-[#183e37]"
                            >
                                <Search aria-hidden="true" /> Preview records
                            </TabsTrigger>
                            <TabsTrigger
                                value="backgrounds"
                                className="min-h-11 whitespace-normal data-[state=active]:bg-[#e8f1ec] data-[state=active]:text-[#183e37]"
                            >
                                <Layers aria-hidden="true" /> Map backgrounds
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="records">
                            <ReviewRecords {...records} reviewUrl={reviewUrl} busy={busy} />
                        </TabsContent>
                        <TabsContent value="backgrounds">
                            <section aria-labelledby="locator-backgrounds-heading" className={cn(panel, 'space-y-4 p-4 sm:p-5')}>
                                <div>
                                    <h2 id="locator-backgrounds-heading" className="font-semibold">
                                        Public map backgrounds
                                    </h2>
                                    <p className={cn('mt-1 text-sm', muted)}>
                                        Only active images approved for public use, or images already selected for the locator, appear here. You can
                                        select one background per category.
                                    </p>
                                    {!visible && (
                                        <p className="mt-2 text-sm font-medium text-slate-700">
                                            Selected backgrounds stay hidden until you publish the locator.
                                        </p>
                                    )}
                                </div>
                                {images.length ? (
                                    <ul className="space-y-2">
                                        {images.map((image) => {
                                            const removing = image.public_locator;
                                            const replacing = images.some(
                                                (other) => other.id !== image.id && other.category === image.category && other.public_locator,
                                            );
                                            return (
                                                <li
                                                    key={image.id}
                                                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e5ebe5] bg-[#fafbf7] p-3 sm:p-4"
                                                >
                                                    <div className="min-w-0 flex-1 basis-52 space-y-1 wrap-anywhere">
                                                        <p className={cn('text-xs font-medium', muted)}>
                                                            {image.category === 'satellite' ? 'Satellite image' : 'Clean map'}
                                                        </p>
                                                        <h3 className="text-sm font-semibold">{image.name}</h3>
                                                        <span
                                                            className={cn(
                                                                'inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                                                                removing ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700',
                                                            )}
                                                        >
                                                            {removing ? (visible ? 'On public map' : 'Selected for public use') : 'Ready to publish'}
                                                        </span>
                                                        {removing && !image.active && (
                                                            <p className={cn('text-xs', muted)}>Not the active background in the admin map.</p>
                                                        )}
                                                    </div>
                                                    <ConfirmChangeButton
                                                        label={removing ? 'Withdraw background' : 'Publish background'}
                                                        title={removing ? 'Withdraw this background?' : 'Publish this background?'}
                                                        description={
                                                            removing
                                                                ? `Remove "${image.name}" from the public map. The uploaded file and saved locations stay unchanged.`
                                                                : `Show "${image.name}" while this cemetery is public.${replacing ? ' This replaces the current public background in the same category.' : ''}`
                                                        }
                                                        removing={removing}
                                                        busy={busy || (!removing && !image.active)}
                                                        onConfirm={() => changeVisibility(!removing, image)}
                                                    />
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <div className="rounded-lg border border-dashed border-[#dce2da] bg-[#fafbf7] p-4">
                                        <p className="text-sm font-semibold">No eligible backgrounds yet</p>
                                        <p className={cn('mt-1 text-sm', muted)}>
                                            The locator can still show plot pins and landmarks without a background image.
                                        </p>
                                    </div>
                                )}
                                <p className={cn('text-sm', muted)}>
                                    In the{' '}
                                    <Link href={mapUrl} className="font-medium text-[#1c5b50] underline underline-offset-2">
                                        admin map
                                    </Link>
                                    , use <strong>Edit map</strong> then <strong>Manage reference files</strong> to upload and activate an eligible
                                    image.
                                </p>
                            </section>
                        </TabsContent>
                    </Tabs>
                </div>
            </div>
        </AppLayout>
    );
}

function ReviewRecords({
    rows,
    q,
    more,
    publishedImages,
    previewWalking,
    reviewUrl,
    busy,
}: ReviewRecordsProps & { reviewUrl: string; busy: boolean }) {
    const [query, setQuery] = useState(q);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [searching, setSearching] = useState(false);
    const resultsPanel = useRef<HTMLElement>(null);
    const previewHeading = useRef<HTMLHeadingElement>(null);
    const selected = rows.find(({ id }) => id === selectedId)?.preview;

    useEffect(() => setQuery(q), [q]);

    const search = (name: string) => {
        if (searching || busy) return;
        router.get(reviewUrl, name ? { q: name } : {}, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => {
                setSearching(true);
                setSelectedId(null);
            },
            onFinish: () => setSearching(false),
        });
    };

    const preview = (id: string) => {
        setSelectedId(id);
        const heading = previewHeading.current;
        const results = resultsPanel.current;
        if (heading && results && heading.getBoundingClientRect().top >= results.getBoundingClientRect().bottom) {
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'start' });
        }
    };

    return (
        <div className="grid items-start gap-4 @[52rem]:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]">
            <section ref={resultsPanel} aria-labelledby="locator-review-search-heading" className={cn(panel, 'space-y-4 p-4')}>
                <div>
                    <h2 id="locator-review-search-heading" className="font-semibold">
                        Find a burial record
                    </h2>
                    <p className={cn('mt-1 text-sm', muted)}>
                        Search by name to preview verified active burials, whether this cemetery is public or hidden.
                    </p>
                </div>
                <form
                    className="space-y-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (query.trim().length >= 2) search(query.trim());
                    }}
                >
                    <label htmlFor="locator-review-name" className="text-sm font-medium">
                        Decedent’s name
                    </label>
                    <Input
                        id="locator-review-name"
                        name="q"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="First or last name"
                        className="h-11 border-[#dce2da]"
                        minLength={2}
                        maxLength={100}
                        required
                    />
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" className={cn('min-h-11 flex-1', primary)} disabled={searching || busy || query.trim().length < 2}>
                            <Search aria-hidden="true" /> {searching ? 'Searching…' : 'Search'}
                        </Button>
                        {(q || query) && (
                            <Button
                                type="button"
                                variant="outline"
                                className="min-h-11"
                                disabled={searching || busy}
                                onClick={() => {
                                    setQuery('');
                                    if (q) search('');
                                }}
                            >
                                Clear
                            </Button>
                        )}
                    </div>
                </form>
                {q && (
                    <div className="space-y-2 border-t border-[#e5ebe5] pt-3">
                        <p role="status" className={cn('text-sm', muted)}>
                            {searching
                                ? 'Searching…'
                                : more
                                  ? 'Showing the first 25 matches. Add another part of the name to narrow the search.'
                                  : rows.length
                                    ? `${rows.length} matching record${rows.length === 1 ? '' : 's'}`
                                    : 'No eligible records match that name.'}
                        </p>
                        <ul className="space-y-2 @[52rem]:max-h-104 @[52rem]:overflow-y-auto @[52rem]:p-1">
                            {rows.map(({ id, preview: place }) => (
                                <li key={id}>
                                    <button
                                        type="button"
                                        aria-pressed={selectedId === id}
                                        aria-controls="locator-staff-preview"
                                        onClick={() => preview(id)}
                                        disabled={searching}
                                        className="block min-h-11 w-full rounded-lg border border-[#dce2da] bg-[#fafbf7] p-3 text-left text-sm wrap-anywhere hover:border-[#8db6a8] aria-pressed:border-[#1c5b50] aria-pressed:bg-[#edf6f1]"
                                    >
                                        <strong className="block">{place.name}</strong>
                                        <span className={cn('block text-xs', muted)}>
                                            {[place.section, place.block, place.plot].filter(Boolean).join(' / ')}
                                        </span>
                                        {place.death && <span className={cn('block text-xs', muted)}>Died {place.death}</span>}
                                        <span className="mt-1 block text-xs font-semibold text-[#1c5b50]">
                                            {place.points.length ? place.precision : 'No exact location yet'}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>
            <section id="locator-staff-preview" aria-labelledby="locator-staff-preview-heading" className={cn(panel, 'overflow-hidden')}>
                <header className="border-b border-[#dce2da] px-4 py-3">
                    <h2 id="locator-staff-preview-heading" ref={previewHeading} tabIndex={-1} className="scroll-mt-20 font-semibold">
                        Record preview
                    </h2>
                    {selected && (
                        <div className="mt-2 space-y-1 text-sm wrap-anywhere" aria-live="polite">
                            <LocationText place={selected} />
                        </div>
                    )}
                </header>
                {selected && hasLocatorMap(selected, previewWalking) ? (
                    <LocatorMap place={selected} images={publishedImages} walking={previewWalking} scrollWheelZoom />
                ) : (
                    <div className="grid min-h-48 place-items-center bg-[#fafbf7] p-5 text-center @[52rem]:min-h-80">
                        <div className={cn('space-y-2 text-sm', muted)}>
                            <MapPin size={26} className="mx-auto" aria-hidden="true" />
                            <p>
                                {selected
                                    ? 'There is no map position to preview for this record.'
                                    : 'Select a search result to preview what citizens will see.'}
                            </p>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}

function ConfirmChangeButton({
    label,
    title,
    description,
    removing,
    busy,
    onConfirm,
}: {
    label: string;
    title: string;
    description: string;
    removing: boolean;
    busy: boolean;
    onConfirm: () => void;
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button
                    type="button"
                    variant={removing ? 'outline' : 'default'}
                    disabled={busy}
                    className={cn('min-h-11 w-full sm:w-auto', removing ? 'border-red-200 text-red-800 hover:bg-red-50 hover:text-red-900' : primary)}
                >
                    {label}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-xl p-4 sm:p-6">
                <AlertDialogHeader className="text-left">
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={onConfirm} className={cn('min-h-11', removing ? 'bg-red-700 text-white hover:bg-red-800' : primary)}>
                        {label}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
