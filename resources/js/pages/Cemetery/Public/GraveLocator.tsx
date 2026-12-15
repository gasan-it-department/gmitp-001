import PublicLayout from '@/layouts/Public/PublicLayout';
import { Check, ChevronRight, MapPin, Search } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import '../Admin/Maps/cemetery-map.css';
import type { WalkingGraph } from '../Admin/Maps/walking-network';
import type { CemeteryOverview } from './locator-overview';
import { hasLocatorMap, LocationText } from './LocatorDetails';
import type { Background, Place, StreetMap } from './LocatorMap';

const LocatorMap = lazy(() => import('./LocatorMap'));

export default function GraveLocator({
    municipality,
    available,
    cemeteries,
    results,
    images,
    walkingBySite,
    streetMap,
    viewBounds,
    q,
    more,
}: {
    municipality: string;
    available: boolean;
    cemeteries: CemeteryOverview[];
    results: (Place & { site_id: string })[];
    images: Background[];
    walkingBySite: Record<string, WalkingGraph>;
    streetMap?: StreetMap | null;
    viewBounds?: Background['bounds'] | null;
    q: string;
    more: boolean;
}) {
    const isGasan = municipality === 'gasan-4905';
    const title = isGasan ? 'GASAN MEMORIAL HERITAGE PARK' : 'Find a grave';
    const [selected, setSelected] = useState<number | null>(null);
    const [pinPulse, setPinPulse] = useState(0);
    const [browseSiteId, setBrowseSiteId] = useState('');
    const mapHeading = useRef<HTMLHeadingElement>(null);
    const resultsHeading = useRef<HTMLHeadingElement>(null);
    const place = selected === null ? null : (results[selected] ?? null);
    const imagesFor = (siteId: string) => images.filter((image) => image.site_id === siteId);
    const site = place
        ? cemeteries.find(({ id }) => id === place.site_id)
        : (cemeteries.find(({ id }) => id === browseSiteId) ??
          cemeteries.find((site) => hasLocatorMap(null, walkingBySite[site.id], site, imagesFor(site.id))) ??
          cemeteries[0]);
    const siteId = place?.site_id ?? site?.id ?? '';
    const siteImages = imagesFor(siteId);
    const walking = walkingBySite[siteId];
    const canShowMap = hasLocatorMap(place, walking, site, siteImages);

    const selectResult = (index: number) => {
        setSelected(index);
        setPinPulse((pulse) => pulse + 1);
        setBrowseSiteId(results[index].site_id);
        if (window.matchMedia('(width < 64rem)').matches) {
            mapHeading.current?.focus({ preventScroll: true });
            mapHeading.current?.scrollIntoView({ block: 'start' });
        }
    };

    const focusResults = () => {
        resultsHeading.current?.focus({ preventScroll: true });
        resultsHeading.current?.scrollIntoView({ block: 'start' });
    };

    return (
        <PublicLayout
            title={isGasan ? 'Gasan Cemetery Map and Grave Locator' : title}
            description={
                isGasan
                    ? 'Find burial locations at Gasan Memorial Heritage Park in Gasan, Marinduque. Search by name and explore the interactive cemetery map.'
                    : undefined
            }
        >
            <section className="cemetery-map-workspace">
                <div className="mx-auto max-w-screen-2xl">
                    <header className="cemetery-map-heading">
                        <p className="font-semibold tracking-widest uppercase">Municipal cemetery</p>
                        <h1>{title}</h1>
                        {isGasan && <p className="font-semibold">Hanapin at alalahanin ang mga mahal sa buhay.</p>}
                        <p>Explore the cemetery map or search by name to find a burial location.</p>
                    </header>
                    {!available ? (
                        <p role="status" className="cemetery-map-notice">
                            The cemetery locator is currently unavailable.
                        </p>
                    ) : (
                        <div className="grid items-start gap-4 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]">
                            <aside aria-labelledby="locator-search-heading" className="min-w-0 rounded-xl border border-(--map-border) bg-white p-4">
                                <h2 id="locator-search-heading" className="mb-3 font-semibold">
                                    Search burial records
                                </h2>
                                <form className="grid gap-2" method="get">
                                    <label htmlFor="locator-name" className="text-sm font-medium">
                                        Decedent’s name
                                    </label>
                                    <input
                                        id="locator-name"
                                        className="min-h-11 w-full min-w-0 rounded-md border border-(--map-border) px-3 text-sm"
                                        name="q"
                                        type="search"
                                        defaultValue={q}
                                        required
                                        minLength={2}
                                        maxLength={100}
                                        placeholder="First or last name"
                                    />
                                    <button className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#1c5b50] px-4 text-sm font-semibold text-white hover:bg-[#183e37]">
                                        <Search aria-hidden="true" size={16} /> Search
                                    </button>
                                </form>
                                {q && !results.length && (
                                    <p role="status" className="mt-4 text-sm text-(--map-muted)">
                                        No matching public record found. Records are still being added. Try another part of the name or contact the
                                        Cemetery Office.
                                    </p>
                                )}
                                {results.length > 0 && (
                                    <div id="locator-search-results" className="mt-4 space-y-2 border-t border-(--map-border) pt-3">
                                        <h3 ref={resultsHeading} tabIndex={-1} className="scroll-mt-20 text-sm font-semibold">
                                            Search results
                                        </h3>
                                        <p className="text-sm text-(--map-muted)">Tap a name to show its location on the map.</p>
                                        {more && (
                                            <p className="text-xs text-(--map-muted)">
                                                Showing the first 25 matches. Add another part of the name to narrow the search.
                                            </p>
                                        )}
                                        <ul className="space-y-2 lg:max-h-[28rem] lg:overflow-y-auto lg:p-1">
                                            {results.map((result, i) => {
                                                const isSelected = selected === i;
                                                const hasExactLocation =
                                                    result.points.length > 0 &&
                                                    (result.precision === 'Plot location' || result.precision === 'Apartment location');
                                                const Indicator = isSelected ? Check : ChevronRight;
                                                return (
                                                    <li key={i}>
                                                        <button
                                                            type="button"
                                                            className="relative block min-h-11 w-full cursor-pointer rounded-lg border border-(--map-border) bg-[#fafbf7] p-3 text-left text-sm wrap-anywhere hover:border-[#8db6a8] hover:bg-[#f0f6f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c5b50] aria-pressed:border-[#1c5b50] aria-pressed:bg-[#edf6f1]"
                                                            aria-pressed={isSelected}
                                                            aria-controls="locator-map-panel"
                                                            onClick={() => selectResult(i)}
                                                        >
                                                            <Indicator
                                                                aria-hidden="true"
                                                                size={18}
                                                                className="absolute top-3 right-3 text-[#1c5b50]"
                                                            />
                                                            <strong className="block pr-6">{result.name}</strong>
                                                            <span className="block text-xs text-(--map-muted)">
                                                                {[result.site, result.apartment, result.plot].filter(Boolean).join(' / ')}
                                                            </span>
                                                            {result.death && (
                                                                <span className="block text-xs text-(--map-muted)">Died {result.death}</span>
                                                            )}
                                                            <span className="mt-2 inline-block rounded-md bg-[#e5f1eb] px-2 py-1 text-xs font-semibold text-[#194b41]">
                                                                {isSelected ? 'Selected' : hasExactLocation ? 'Show on map' : 'View burial details'}
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}
                            </aside>
                            <section
                                id="locator-map-panel"
                                aria-labelledby="locator-map-heading"
                                className="min-w-0 overflow-hidden rounded-xl border border-(--map-border) bg-white"
                            >
                                <div className="border-b border-(--map-border) px-4 py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h2 id="locator-map-heading" tabIndex={-1} ref={mapHeading} className="scroll-mt-20 font-semibold">
                                            Cemetery map
                                        </h2>
                                        {place && (
                                            <button type="button" className="cemetery-map-button min-h-11" onClick={() => setSelected(null)}>
                                                Back to overview
                                            </button>
                                        )}
                                    </div>
                                    {place ? (
                                        <div id="locator-burial-details" className="mt-2 space-y-1 text-sm wrap-anywhere" aria-live="polite">
                                            <LocationText place={place} />
                                        </div>
                                    ) : (
                                        <div className="mt-1 space-y-2 text-sm text-(--map-muted)">
                                            {cemeteries.length > 1 ? (
                                                <label className="flex flex-wrap items-center gap-2">
                                                    Cemetery
                                                    <select
                                                        className="min-h-11 max-w-full rounded-md border border-(--map-border) bg-white px-2"
                                                        value={siteId}
                                                        onChange={(event) => setBrowseSiteId(event.target.value)}
                                                    >
                                                        {cemeteries.map(({ id, name }) => (
                                                            <option key={id} value={id}>
                                                                {name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                            ) : (
                                                <p>{site?.name}</p>
                                            )}
                                            {!!site?.pins.length && <p>Select a dot for the plot label. Select a numbered group to zoom in.</p>}
                                            {results.length > 0 && (
                                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-teal-950">
                                                    <div>
                                                        <p className="font-semibold">No result selected</p>
                                                        <p>Choose a name to view its burial details and any mapped location.</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="min-h-11 rounded-md bg-[#1c5b50] px-3 text-sm font-semibold text-white hover:bg-[#183e37] focus-visible:outline-2 focus-visible:outline-offset-2"
                                                        aria-controls="locator-search-results"
                                                        onClick={focusResults}
                                                    >
                                                        Choose a result
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                                {canShowMap ? (
                                    <Suspense fallback={<div className="min-h-56 lg:min-h-[28rem]" />}>
                                        {typeof window !== 'undefined' && (
                                            <LocatorMap
                                                key={siteId}
                                                place={place}
                                                images={siteImages}
                                                walking={walking}
                                                overview={site}
                                                streetMap={streetMap}
                                                viewBounds={viewBounds}
                                                pinPulse={pinPulse}
                                                hideCompassOnMobile
                                                scrollWheelZoom
                                            />
                                        )}
                                    </Suspense>
                                ) : (
                                    <div className="grid min-h-56 place-items-center bg-[#fafbf7] p-6 text-center lg:min-h-[28rem]">
                                        <div className="space-y-2 text-sm text-(--map-muted)">
                                            <MapPin aria-hidden="true" className="mx-auto" size={28} />
                                            <p>
                                                {place
                                                    ? 'There is no map position for this burial yet.'
                                                    : 'The map for this cemetery is not ready yet.'}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </section>
                        </div>
                    )}
                </div>
            </section>
        </PublicLayout>
    );
}
