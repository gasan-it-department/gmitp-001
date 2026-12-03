import PublicLayout from '@/layouts/Public/PublicLayout';
import { MapPin, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import '../Admin/Maps/cemetery-map.css';
import type { WalkingGraph } from '../Admin/Maps/walking-network';
import type { CemeteryOverview } from './locator-overview';
import LocatorMap, { hasLocatorMap, LocationText, type Background, type Place, type StreetMap } from './LocatorMap';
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
    const [browseSiteId, setBrowseSiteId] = useState('');
    const mapHeading = useRef<HTMLHeadingElement>(null);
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
        setBrowseSiteId(results[index].site_id);
        if (window.matchMedia('(width < 64rem)').matches) {
            mapHeading.current?.focus({ preventScroll: true });
            mapHeading.current?.scrollIntoView({ block: 'start' });
        }
    };

    return (
        <PublicLayout title={title}>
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
                                    <div className="mt-4 space-y-2 border-t border-(--map-border) pt-3">
                                        <h3 className="text-sm font-semibold">Search results</h3>
                                        {more && (
                                            <p className="text-xs text-(--map-muted)">
                                                Showing the first 25 matches. Add another part of the name to narrow the search.
                                            </p>
                                        )}
                                        <ul className="space-y-2 lg:max-h-[28rem] lg:overflow-y-auto lg:p-1">
                                            {results.map((result, i) => (
                                                <li key={i}>
                                                    <button
                                                        type="button"
                                                        className="block min-h-11 w-full rounded-lg border border-(--map-border) bg-[#fafbf7] p-3 text-left text-sm wrap-anywhere hover:border-[#8db6a8] aria-pressed:border-[#1c5b50] aria-pressed:bg-[#edf6f1]"
                                                        aria-pressed={selected === i}
                                                        aria-controls="locator-map-panel"
                                                        onClick={() => selectResult(i)}
                                                    >
                                                        <strong className="block">{result.name}</strong>
                                                        <span className="block text-xs text-(--map-muted)">
                                                            {[result.site, result.apartment, result.plot].filter(Boolean).join(' / ')}
                                                        </span>
                                                        {result.death && (
                                                            <span className="block text-xs text-(--map-muted)">Died {result.death}</span>
                                                        )}
                                                        <span className="mt-1 block text-xs font-semibold">
                                                            {result.points.length
                                                                ? 'Show on map'
                                                                : hasLocatorMap(
                                                                        result,
                                                                        walkingBySite[result.site_id],
                                                                        cemeteries.find(({ id }) => id === result.site_id),
                                                                        imagesFor(result.site_id),
                                                                    )
                                                                  ? 'Show cemetery map'
                                                                  : 'View details'}
                                                        </span>
                                                    </button>
                                                </li>
                                            ))}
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
                                        </div>
                                    )}
                                </div>
                                {canShowMap ? (
                                    <LocatorMap
                                        key={siteId}
                                        place={place}
                                        images={siteImages}
                                        walking={walking}
                                        overview={site}
                                        streetMap={streetMap}
                                        viewBounds={viewBounds}
                                        hideCompassOnMobile
                                        scrollWheelZoom
                                    />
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
