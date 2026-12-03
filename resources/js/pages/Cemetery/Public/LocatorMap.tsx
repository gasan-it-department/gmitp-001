import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Info } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import '../Admin/Maps/cemetery-map.css';
import { findWalkingRouteToMarker, walkwayPoints, type MapPoint, type WalkingGraph } from '../Admin/Maps/walking-network';
import MapCompass from '../Components/MapCompass';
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

const landmarkLabelZoom = 19;
const walkwayColor = '#0f766e';
const routeColor = '#15803d';
const walkingPane = 'locatorWalking';
const selectionPane = 'locatorSelection';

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
    scrollWheelZoom = false,
}: {
    place: Place | null;
    images: Background[];
    walking?: WalkingGraph | null;
    overview?: CemeteryOverview;
    scrollWheelZoom?: boolean;
}) {
    const node = useRef<HTMLDivElement>(null);
    const fitMap = useRef<((includePosition?: boolean) => void) | null>(null);
    const [walkingLayer] = useState(() => L.featureGroup());
    const [walkwayVisibility, setWalkwayVisibility] = useState<boolean | null>(null);
    const [showRoute, setShowRoute] = useState(false);
    const [selected, setSelected] = useState('');
    const [tracking, setTracking] = useState(false);
    const [status, setStatus] = useState('');
    const image = images.find((i) => i.url === selected) ?? images[0];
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
        let imageBounds: L.LatLngBounds | undefined;
        if (image) {
            const [w, s, e, n] = image.bounds;
            imageBounds = L.latLngBounds([s, w], [n, e]);
            if (!hasBoundary || !fullBounds.isValid()) fullBounds.extend(imageBounds);
        }
        if (!fullBounds.isValid()) return;
        const map = L.map(node.current, { maxZoom: 22, minZoom: 12, scrollWheelZoom });
        map.createPane(walkingPane).style.zIndex = '350';
        map.createPane(selectionPane).style.zIndex = '460';
        if (image && imageBounds) L.imageOverlay(image.url, imageBounds, { pane: 'tilePane' }).addTo(map);

        const gate = markers.find(({ kind }) => kind === 'gate');
        const focusBounds = points.length ? L.latLngBounds([...points, ...(gate ? [latLng(gate.point)] : markerPoints)]) : fullBounds;
        map.fitBounds(focusBounds, { padding: [32, 32], maxZoom: 19 });

        if (overview) addCemeteryOutlines(map, overview, points.length > 0);
        walkingLayer.addTo(map);
        const destination = hasPin ? L.latLng(points[0]) : null;
        if (overview) addPlotPins(map, overview.pins, destination, points.length > 0);

        const selection = { pane: selectionPane, color: '#9f1239', interactive: false };
        if (points.length === 1) {
            L.circleMarker(points[0], { ...selection, radius: hasPin ? 10 : 8, fillOpacity: hasPin ? 0.85 : 0.24 }).addTo(map);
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
                    map.setMinZoom(0);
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
            fitMap.current = null;
            map.remove();
        };
    }, [place, image, markers, walkways, walkingLayer, hasPin, overview, scrollWheelZoom, tracking]);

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
    return (
        <section aria-label="Location map">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                <button
                    type="button"
                    aria-pressed={tracking}
                    className="cemetery-map-button min-h-11 border-slate-200 aria-pressed:ring-2 aria-pressed:ring-teal-700"
                    onClick={() => {
                        setStatus(tracking ? 'Location tracking stopped.' : 'Finding your location...');
                        setTracking(!tracking);
                    }}
                >
                    {tracking ? 'Stop tracking' : 'My location'}
                </button>
                <button type="button" className="cemetery-map-button min-h-11 border-slate-200" onClick={() => fitMap.current?.()}>
                    Fit map
                </button>
                {walkways.length > 0 && (
                    <button
                        type="button"
                        aria-pressed={showWalkways}
                        className="cemetery-map-button min-h-11 border-slate-200 aria-pressed:ring-2 aria-pressed:ring-teal-700"
                        onClick={() => setWalkwayVisibility(!showWalkways)}
                    >
                        Show walkways
                    </button>
                )}
                {route && (
                    <button
                        type="button"
                        aria-pressed={showRoute}
                        className="cemetery-map-button min-h-11 border-slate-200 aria-pressed:ring-2 aria-pressed:ring-green-700"
                        onClick={() => setShowRoute(!showRoute)}
                    >
                        Show walking route
                    </button>
                )}
                {images.length > 1 && (
                    <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold sm:ml-auto">
                        Map background
                        <select
                            className="min-h-11 max-w-full min-w-0 rounded-md border border-slate-200 bg-white px-2"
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
            <div className="cemetery-map-canvas relative isolate lg:h-[clamp(26rem,55dvh,44rem)]">
                <div ref={node} className="absolute inset-0 z-0" aria-label="Cemetery map canvas" />
                <MapCompass />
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
                <small>{image ? image.attribution : 'No published background image.'}</small>
            </footer>
        </section>
    );
}
