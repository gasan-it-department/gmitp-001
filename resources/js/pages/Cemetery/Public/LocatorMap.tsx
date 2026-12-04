import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Info, LocateFixed, Maximize, Route } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import '../Admin/Maps/cemetery-map.css';
import { findWalkingRouteToMarker, walkwayPoints, type MapPoint, type WalkingGraph } from '../Admin/Maps/walking-network';
import MapCompass from '../Components/MapCompass';
import './locator-map.css';
import { addCemeteryOutlines, addPlotPins, latLng, plotPinColor, type CemeteryOverview } from './locator-overview';

export type Place = {
    name: string;
    birth: string | null;
    death: string | null;
    site: string;
    section: string | null;
    block: string | null;
    apartment: string | null;
    plot: string;
    precision: string;
    points: MapPoint[];
    walkway_access_id: string | null;
};
export type Background = {
    site_id: string;
    name: string;
    category: string;
    attribution: string;
    bounds: [number, number, number, number];
    url: string;
};
export type StreetMap = {
    url: string | null;
    attribution: string;
    maxNativeZoom: number;
};

const landmarkLabelZoom = 19;
const locatorMaxZoom = 22;
const walkwayColor = '#0f766e';
const routeColor = '#15803d';
const walkingPane = 'locatorWalking';
const streetsPane = 'locator-streets';
const selectionPane = 'locatorSelection';
const mapActionClass =
    'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2';

function geographicBounds([west, south, east, north]: Background['bounds']) {
    return L.latLngBounds([south, west], [north, east]);
}

export function hasLocatorMap(place: Place | null, walking?: WalkingGraph | null, overview?: CemeteryOverview, images: Background[] = []): boolean {
    return Boolean(
        place?.points.length ||
            walking?.walkways.length ||
            walking?.markers.some(({ kind }) => kind !== 'junction') ||
            (overview && (overview.boundary.length >= 3 || overview.sections.some(({ points }) => points.length) || overview.pins.length)) ||
            images.length,
    );
}

function addOrientationMarkers(map: L.Map, markers: WalkingGraph['markers']) {
    for (const {
        kind,
        label,
        point: [x, y],
    } of markers) {
        const gate = kind === 'gate';
        const text = document.createElement('span');
        text.textContent = label;
        const marker = L.marker([y, x], {
            title: label,
            icon: L.divIcon({
                className: gate ? 'public-locator-gate' : 'public-locator-landmark',
                html: gate
                    ? '<span class="block size-full rounded-sm border-2 border-white bg-teal-800 shadow"></span>'
                    : '<span class="block size-full rotate-45 rounded-sm border-2 border-white bg-violet-700 shadow"></span>',
                iconSize: gate ? [16, 16] : [12, 12],
            }),
        })
            .addTo(map)
            .bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -10] });
        marker.getElement()?.setAttribute('aria-label', label);
        if (!gate) {
            const syncLabel = () => {
                if (map.getZoom() >= landmarkLabelZoom) marker.openTooltip();
                else marker.closeTooltip();
            };
            map.on('zoomend', syncLabel);
            syncLabel();
        }
    }
}

export function LocationText({ place: p }: { place: Place }) {
    const areaOnly = p.precision.endsWith(' area only');
    const needsLocationNotice = p.precision === 'Not mapped' || areaOnly;

    return (
        <>
            <strong>{p.name}</strong>
            <p>{[p.birth && 'Born ' + p.birth, p.death && 'Died ' + p.death].filter(Boolean).join(' · ')}</p>
            <p>{[p.site, p.section, p.block, p.apartment, p.plot].filter(Boolean).join(' / ')}</p>
            {needsLocationNotice ? (
                <div
                    role="note"
                    aria-label="Map accuracy"
                    className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950"
                >
                    <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                        <p className="font-semibold">Exact location not yet mapped.</p>
                        <p className="mt-1">
                            {areaOnly
                                ? `${p.precision}. The map shows the general area, not the exact grave.`
                                : 'Ask the Cemetery Office for help finding the grave using the burial details above.'}
                        </p>
                    </div>
                </div>
            ) : (
                <p className="font-medium text-teal-800">
                    {p.precision}
                    {p.precision === 'Apartment location' && ' · Use the niche label to find the compartment.'}
                </p>
            )}
        </>
    );
}

export default function LocatorMap({
    place,
    images,
    walking,
    overview,
    streetMap,
    viewBounds,
    pinPulse = 0,
    hideCompassOnMobile = false,
    scrollWheelZoom = false,
}: {
    place: Place | null;
    images: Background[];
    walking?: WalkingGraph | null;
    overview?: CemeteryOverview;
    streetMap?: StreetMap | null;
    viewBounds?: Background['bounds'] | null;
    pinPulse?: number;
    hideCompassOnMobile?: boolean;
    scrollWheelZoom?: boolean;
}) {
    const node = useRef<HTMLDivElement>(null);
    const fitMap = useRef<((includePosition?: boolean) => void) | null>(null);
    const destinationOnMap = useRef<{ map: L.Map; point: L.LatLng } | null>(null);
    const [walkingLayer] = useState(() => L.featureGroup());
    const [streetsLayer] = useState(() => L.layerGroup());
    const [showStreets, setShowStreets] = useState(true);
    const [walkwayVisibility, setWalkwayVisibility] = useState<boolean | null>(null);
    const [showRoute, setShowRoute] = useState(false);
    const [selected, setSelected] = useState('');
    const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
    const [tracking, setTracking] = useState(false);
    const [status, setStatus] = useState('');
    const viewLimit = useMemo(() => (viewBounds ? geographicBounds(viewBounds) : undefined), [viewBounds]);
    const image = images.find((i) => i.url === selected) ?? images[0];
    const backgroundUnavailable = Boolean(image && failedImageUrl === image.url);
    const exactLocation = place?.precision === 'Plot location' || place?.precision === 'Apartment location';
    const hasPin = exactLocation && place?.points.length === 1;
    const accessId = hasPin ? place?.walkway_access_id : null;
    const showWalkways = walkwayVisibility ?? place === null;
    const { markers, walkways } = useMemo(() => {
        const markers = walking?.markers ?? [];
        const byId = new Map(markers.map((marker) => [marker.id, marker]));
        return {
            markers: markers.filter(({ kind }) => kind !== 'junction'),
            walkways: walking?.walkways.map((path) => walkwayPoints(path, byId)).filter((points) => points.length >= 2) ?? [],
        };
    }, [walking]);
    const route = useMemo(() => (walking && accessId ? findWalkingRouteToMarker(walking, accessId) : null), [walking, accessId]);

    useEffect(() => {
        if (!node.current) return;
        const points = place?.points.map(latLng) ?? [];
        const markerPoints = markers.map(({ point }) => latLng(point));
        const hasBoundary = overview && overview.boundary.length >= 3;
        const fullBounds = L.latLngBounds([
            ...points,
            ...markerPoints,
            ...walkways.flatMap((points) => points.map(latLng)),
            ...(hasBoundary ? overview.boundary.map(latLng) : []),
            ...(overview?.sections.flatMap(({ points }) => points.map(latLng)) ?? []),
            ...(overview?.pins.map(({ point }) => latLng(point)) ?? []),
        ]);
        const imageBounds = image && geographicBounds(image.bounds);
        if (imageBounds && (!hasBoundary || !fullBounds.isValid())) fullBounds.extend(imageBounds);
        if (!fullBounds.isValid()) return;
        const map = L.map(node.current, {
            maxZoom: locatorMaxZoom,
            minZoom: viewLimit ? 0 : 12,
            maxBounds: viewLimit,
            maxBoundsViscosity: 1,
            scrollWheelZoom,
        });
        const updateZoomLimit = () => {
            if (!viewLimit) return;
            map.setMinZoom(0);
            map.setMinZoom(map.getBoundsZoom(viewLimit));
        };
        if (viewLimit) {
            updateZoomLimit();
            map.on('resize', updateZoomLimit);
        }
        map.createPane(streetsPane).style.zIndex = '180';
        map.createPane(walkingPane).style.zIndex = '350';
        map.createPane(selectionPane).style.zIndex = '460';
        streetsLayer.addTo(map);
        let background: L.ImageOverlay | undefined;
        if (image && imageBounds) {
            const overlay = L.imageOverlay(image.url, imageBounds, { pane: 'tilePane', opacity: 0 });
            background = overlay
                .on('load', () => {
                    overlay.setOpacity(1);
                    setFailedImageUrl(null);
                })
                .on('error', () => {
                    overlay.remove();
                    setFailedImageUrl(image.url);
                })
                .addTo(map);
        }

        const gate = markers.find(({ kind }) => kind === 'gate');
        const focusBounds = points.length ? L.latLngBounds([...points, ...(gate ? [latLng(gate.point)] : markerPoints)]) : fullBounds;
        map.fitBounds(focusBounds, { padding: [32, 32], maxZoom: 19 });

        if (overview) addCemeteryOutlines(map, overview, points.length > 0);
        walkingLayer.addTo(map);
        const destination = hasPin ? L.latLng(points[0]) : null;
        destinationOnMap.current = destination ? { map, point: destination } : null;
        if (overview) addPlotPins(map, overview.pins, destination, points.length > 0);

        const selection = { pane: selectionPane, color: '#9f1239', interactive: false };
        if (points.length === 1) {
            L.circleMarker(points[0], {
                ...selection,
                className: hasPin ? 'public-locator-destination-pin' : undefined,
                radius: hasPin ? 10 : 8,
                fillOpacity: hasPin ? 0.85 : 0.24,
            }).addTo(map);
        } else if (points.length > 1) {
            L.polygon(points, { ...selection, fillOpacity: 0.12 }).addTo(map);
        }
        addOrientationMarkers(map, markers);

        let currentPosition: L.LatLng | null = null;
        fitMap.current = (includePosition = true) => {
            const area = includePosition && points.length ? L.latLngBounds([...points, ...markerPoints]) : focusBounds;
            const bounds = L.latLngBounds(area.getSouthWest(), area.getNorthEast());
            if (includePosition && currentPosition) bounds.extend(currentPosition);
            const walkingBounds = walkingLayer.getBounds();
            if (walkingBounds.isValid()) bounds.extend(walkingBounds);
            map.fitBounds(bounds, { padding: [32, 32], maxZoom: 19 });
        };
        if (tracking) {
            let marker: L.CircleMarker | undefined;
            let accuracy: L.Circle | undefined;
            let connector: L.Polyline | undefined;
            map.on('locationfound', (event: L.LocationEvent) => {
                if (viewLimit && !viewLimit.contains(event.latlng)) {
                    currentPosition = null;
                    marker?.remove();
                    accuracy?.remove();
                    connector?.remove();
                    marker = undefined;
                    accuracy = undefined;
                    connector = undefined;
                    setStatus('You are outside the cemetery map area. Your location is not saved.');
                    return;
                }
                currentPosition = event.latlng;
                if (!marker) {
                    marker = L.circleMarker(event.latlng, { pane: selectionPane, radius: 7, color: '#fff', fillColor: '#2563eb', fillOpacity: 1 })
                        .bindTooltip('My location')
                        .addTo(map);
                    accuracy = L.circle(event.latlng, { radius: event.accuracy, color: '#2563eb', weight: 1 }).addTo(map);
                    if (destination) {
                        connector = L.polyline([event.latlng, destination], {
                            className: 'public-locator-connector',
                            color: '#1e40af',
                            weight: 3,
                            dashArray: '1 7',
                            lineCap: 'round',
                            interactive: false,
                        })
                            .addTo(map)
                            .bringToBack();
                    }
                    if (!viewLimit) map.setMinZoom(0);
                    const area = points.length ? L.latLngBounds(points) : fullBounds;
                    const bounds = L.latLngBounds(area.getSouthWest(), area.getNorthEast()).extend(event.latlng);
                    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 19 });
                } else {
                    marker.setLatLng(event.latlng);
                    accuracy?.setLatLng(event.latlng).setRadius(event.accuracy);
                    if (destination) connector?.setLatLngs([event.latlng, destination]);
                }
                setStatus(
                    'Blue dot: your location. Estimated accuracy: ' +
                        Math.round(event.accuracy) +
                        ' m. Your location is not saved.' +
                        (destination ? ' Dotted line: straight-line guide, not a walking route.' : ''),
                );
            });
            map.on('locationerror', () => {
                setStatus('Location unavailable. Check device location and browser permission, then try again.');
                setTracking(false);
            });
            map.locate({ watch: true, enableHighAccuracy: true });
        }
        return () => {
            if (tracking) map.stopLocate();
            background?.off();
            fitMap.current = null;
            destinationOnMap.current = null;
            map.off('resize', updateZoomLimit);
            map.remove();
        };
    }, [place, image, markers, walkways, walkingLayer, streetsLayer, hasPin, overview, scrollWheelZoom, tracking, viewLimit]);

    useEffect(() => {
        const destination = destinationOnMap.current;
        if (!pinPulse || !destination || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const ring = L.circleMarker(destination.point, {
            pane: selectionPane,
            className: 'public-locator-pin-pulse',
            radius: 12,
            color: '#9f1239',
            weight: 2,
            fill: false,
            interactive: false,
        }).addTo(destination.map);
        const remove = () => ring.remove();
        const path = ring.getElement();
        path?.addEventListener('animationend', remove, { once: true });
        return () => {
            path?.removeEventListener('animationend', remove);
            remove();
        };
    }, [pinPulse]);

    useEffect(() => {
        if (!showStreets || !streetMap?.url) return;

        const tiles = L.tileLayer(streetMap.url, {
            pane: streetsPane,
            attribution: streetMap.attribution,
            maxNativeZoom: streetMap.maxNativeZoom,
            maxZoom: locatorMaxZoom,
            bounds: viewLimit,
            updateWhenIdle: true,
            referrerPolicy: 'strict-origin-when-cross-origin',
        }).addTo(streetsLayer);

        return () => {
            streetsLayer.removeLayer(tiles);
        };
    }, [showStreets, streetMap, streetsLayer, viewLimit]);

    useEffect(() => {
        walkingLayer.clearLayers();
        if (showWalkways && walkways.length) {
            L.polyline(
                walkways.map((points) => points.map(latLng)),
                {
                    pane: walkingPane,
                    color: walkwayColor,
                    weight: 3,
                    interactive: false,
                    className: 'public-locator-walkways',
                },
            ).addTo(walkingLayer);
        }
        if (showRoute && route && route.points.length > 1) {
            const points = route.points.map(latLng);
            L.polyline(points, { pane: walkingPane, color: '#fff', weight: 8, interactive: false }).addTo(walkingLayer);
            L.polyline(points, {
                pane: walkingPane,
                color: routeColor,
                weight: 5,
                interactive: false,
                className: 'public-locator-walking-route',
            }).addTo(walkingLayer);
            L.circleMarker(latLng(route.access.point), {
                pane: walkingPane,
                radius: 5,
                color: '#fff',
                fillColor: routeColor,
                fillOpacity: 1,
                interactive: false,
            }).addTo(walkingLayer);
        }
        if (place && walkingLayer.getBounds().isValid()) fitMap.current?.(false);
    }, [place, route, showRoute, showWalkways, walkways, walkingLayer]);

    if (!hasLocatorMap(place, null, overview, images) && !markers.length && !walkways.length) {
        return <p>No verified map position is available.</p>;
    }
    const layerOptions = [
        {
            available: Boolean(streetMap?.url),
            label: 'Surrounding streets',
            visible: showStreets,
            onToggle: () => setShowStreets((visible) => !visible),
        },
        {
            available: walkways.length > 0,
            label: 'Show walkways',
            visible: showWalkways,
            onToggle: () => setWalkwayVisibility(!showWalkways),
        },
    ].filter(({ available }) => available);

    return (
        <section aria-label="Location map">
            <div className="@container grid gap-3 px-3 py-3 sm:px-4">
                <div role="group" aria-label="Map actions" className="grid grid-cols-2 gap-2 @lg:flex @lg:flex-wrap">
                    <button
                        type="button"
                        aria-pressed={tracking}
                        className={`${mapActionClass} border-blue-700 bg-blue-700 text-white hover:bg-blue-800 focus-visible:outline-blue-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-800`}
                        onClick={() => {
                            setStatus(tracking ? 'Location tracking stopped.' : 'Finding your location...');
                            setTracking(!tracking);
                        }}
                    >
                        <LocateFixed aria-hidden="true" className="shrink-0" size={16} />
                        {tracking ? 'Stop tracking' : 'My location'}
                    </button>
                    <button
                        type="button"
                        className={`${mapActionClass} border-(--map-border) bg-white hover:bg-slate-50`}
                        onClick={() => fitMap.current?.(!viewLimit)}
                    >
                        <Maximize aria-hidden="true" className="shrink-0" size={16} />
                        Fit map
                    </button>
                    {route && (
                        <button
                            type="button"
                            aria-pressed={showRoute}
                            className={`${mapActionClass} col-span-2 border-green-200 bg-green-50 text-green-900 hover:bg-green-100 aria-pressed:border-green-700 aria-pressed:bg-green-100`}
                            onClick={() => setShowRoute(!showRoute)}
                        >
                            <Route aria-hidden="true" className="shrink-0" size={16} />
                            Show walking route
                        </button>
                    )}
                </div>
                {(layerOptions.length > 0 || images.length > 1) && (
                    <div
                        role="group"
                        aria-label="Map layers"
                        className="min-w-0 space-y-2 rounded-lg border border-(--map-border) bg-[#f7f9f6] p-2.5"
                    >
                        <p className="text-xs font-semibold">Map layers</p>
                        <div className="grid min-w-0 items-center gap-2 @2xl:flex @2xl:flex-wrap @2xl:justify-between">
                            {layerOptions.length > 0 && (
                                <div className="grid min-w-0 auto-cols-fr grid-flow-col gap-2 @lg:flex @lg:flex-wrap">
                                    {layerOptions.map(({ label, visible, onToggle }) => (
                                        <button
                                            key={label}
                                            type="button"
                                            aria-pressed={visible}
                                            className="group flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-(--map-border) bg-white px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:border-teal-700 aria-pressed:bg-teal-50"
                                            onClick={onToggle}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="grid size-4 shrink-0 place-items-center rounded-sm border border-slate-400 group-aria-pressed:border-teal-700 group-aria-pressed:bg-teal-700"
                                            >
                                                {visible && <Check size={12} className="text-white" />}
                                            </span>
                                            <span>{label}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {images.length > 1 && (
                                <label className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-xs font-semibold @2xl:w-68">
                                    Map background
                                    <select
                                        className="min-h-11 w-full min-w-0 truncate rounded-md border border-(--map-border) bg-white px-2 font-normal"
                                        value={image.url}
                                        onChange={(e) => setSelected(e.target.value)}
                                    >
                                        {images.map((i) => (
                                            <option key={i.url} value={i.url}>
                                                {i.category === 'satellite' ? 'Satellite' : 'Map'}: {i.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                        </div>
                    </div>
                )}
                <p role="status" className={status ? 'w-full text-xs text-slate-600' : 'sr-only'}>
                    {status}
                </p>
                {showRoute && route ? (
                    <p aria-live="polite" className="w-full text-sm text-green-800">
                        {route.gate.id === route.access.id
                            ? 'The access point for this location is at the Main Gate.'
                            : `Follow the solid green line from Main Gate to ${route.access.kind === 'junction' ? 'the walkway access point' : route.access.label}. The pin marks the burial location.`}
                    </p>
                ) : hasPin && !route ? (
                    <p className="w-full text-xs text-slate-600">A walking route to this location is not yet mapped.</p>
                ) : null}
            </div>
            {backgroundUnavailable && (
                <p role="status" className="border-y border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950">
                    The background image could not load. Saved locations and walkways can still be viewed.
                </p>
            )}
            <div className="cemetery-map-canvas relative isolate lg:h-[clamp(26rem,55dvh,44rem)]">
                <div ref={node} className="absolute inset-0 z-0" aria-label="Cemetery map canvas" />
                <div className={hideCompassOnMobile ? 'hidden md:block' : undefined}>
                    <MapCompass />
                </div>
            </div>
            <footer className="cemetery-map-legend border-t border-slate-200 text-slate-600">
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {!!place?.points.length && (
                        <span>
                            <i aria-hidden="true" className="bg-[#9f1239]" />
                            {exactLocation ? 'Selected location' : 'Approximate area'}
                        </span>
                    )}
                    {!!overview?.pins.length && (
                        <span>
                            <i aria-hidden="true" style={{ backgroundColor: plotPinColor }} />
                            Mapped plots
                        </span>
                    )}
                    {overview?.sections.some(({ points }) => points.length > 0) && (
                        <span>
                            <span aria-hidden="true" className="h-0.5 w-4 rounded bg-[#547d9a]" /> Sections
                        </span>
                    )}
                    {markers.some(({ kind }) => kind === 'gate') && (
                        <span>
                            <i aria-hidden="true" className="!rounded-none bg-teal-800" />
                            Main Gate
                        </span>
                    )}
                    {markers.some(({ kind }) => kind === 'landmark') && (
                        <span>
                            <i aria-hidden="true" className="rotate-45 !rounded-none bg-violet-700" />
                            Landmark
                        </span>
                    )}
                    {showWalkways && walkways.length > 0 && (
                        <span>
                            <span aria-hidden="true" className="h-0.5 w-4 rounded bg-[#0f766e]" /> Walkways
                        </span>
                    )}
                    {showRoute && route && route.points.length > 1 && (
                        <span>
                            <span aria-hidden="true" className="h-1 w-4 rounded bg-[#15803d]" /> Walking route
                        </span>
                    )}
                </div>
                {!backgroundUnavailable && <small>{image ? image.attribution : 'No published background image.'}</small>}
            </footer>
        </section>
    );
}
