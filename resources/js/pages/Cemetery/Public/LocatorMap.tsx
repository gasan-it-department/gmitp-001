import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import '../Admin/Maps/cemetery-map.css';
import { findWalkingRouteToMarker, walkwayPoints, type MapPoint, type WalkingGraph } from '../Admin/Maps/walking-network';
import MapCompass from '../Components/MapCompass';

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
const latLng = ([x, y]: MapPoint): L.LatLngTuple => [y, x];

export function hasLocatorMap(place: Place, walking?: WalkingGraph | null): boolean {
    return place.points.length > 0 || Boolean(walking?.walkways.length || walking?.markers.some(({ kind }) => kind !== 'junction'));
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
    return (
        <>
            <strong>{p.name}</strong>
            <p>{[p.birth && 'Born ' + p.birth, p.death && 'Died ' + p.death].filter(Boolean).join(' · ')}</p>
            <p>{[p.site, p.section, p.block, p.apartment, p.plot].filter(Boolean).join(' / ')}</p>
            <p className="font-medium text-teal-800">
                {p.precision === 'Not mapped' ? 'Exact location not yet mapped.' : p.precision}
                {p.precision === 'Apartment location'
                    ? ' · Use the niche label to find the compartment.'
                    : p.precision.includes('area')
                      ? ' · Exact plot location not verified.'
                      : ''}
            </p>
        </>
    );
}

export default function LocatorMap({
    place,
    images,
    walking,
    scrollWheelZoom = false,
}: {
    place: Place;
    images: Background[];
    walking?: WalkingGraph | null;
    scrollWheelZoom?: boolean;
}) {
    const node = useRef<HTMLDivElement>(null);
    const fitMap = useRef<((includePosition?: boolean) => void) | null>(null);
    const [walkingLayer] = useState(() => L.featureGroup());
    const [showWalkways, setShowWalkways] = useState(false);
    const [showRoute, setShowRoute] = useState(false);
    const [selected, setSelected] = useState('');
    const [tracking, setTracking] = useState(false);
    const [status, setStatus] = useState('');
    const image = images.find((i) => i.url === selected) ?? images[0];
    const hasPin = place.points.length === 1 && (place.precision === 'Plot location' || place.precision === 'Apartment location');
    const accessId = hasPin ? place.walkway_access_id : null;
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
        if (!node.current || (!place.points.length && !markers.length && !walkways.length)) return;
        const map = L.map(node.current, { maxZoom: 22, minZoom: 12, scrollWheelZoom });
        map.createPane(walkingPane).style.zIndex = '350';
        if (image) {
            const [w, s, e, n] = image.bounds;
            L.imageOverlay(
                image.url,
                [
                    [s, w],
                    [n, e],
                ],
                { pane: 'tilePane' },
            ).addTo(map);
        }
        walkingLayer.addTo(map);
        const points = place.points.map(([x, y]) => L.latLng(y, x));
        const destination = hasPin ? points[0] : null;
        if (points.length === 1) {
            L.circleMarker(points[0], { radius: 10, color: '#9f1239', fillOpacity: 0.85 }).addTo(map);
        } else if (points.length > 1) {
            L.polygon(points, { color: '#9f1239', fillOpacity: 0.12 }).addTo(map);
        }
        const overviewMarkers =
            points.length && markers.some(({ kind }) => kind === 'gate') ? markers.filter(({ kind }) => kind === 'gate') : markers;
        const overview = [...points, ...overviewMarkers.map(({ point: [x, y] }) => L.latLng(y, x))];
        const overviewBounds = L.latLngBounds(overview.length ? overview : walkways.flat().map(latLng));
        map.fitBounds(overviewBounds, { padding: [32, 32], maxZoom: 19 });
        addOrientationMarkers(map, markers);
        const mapPoints = [...points, ...markers.map(({ point: [x, y] }) => L.latLng(y, x))];
        let currentPosition: L.LatLng | null = null;
        fitMap.current = (includePosition = true) => {
            const bounds = L.latLngBounds(includePosition ? (currentPosition ? [...mapPoints, currentPosition] : mapPoints) : overview);
            const walkingBounds = walkingLayer.getBounds();
            if (walkingBounds.isValid()) bounds.extend(walkingBounds);
            map.fitBounds(bounds.isValid() ? bounds : overviewBounds, { padding: [32, 32], maxZoom: 19 });
        };
        if (tracking) {
            let marker: L.CircleMarker | undefined;
            let accuracy: L.Circle | undefined;
            let connector: L.Polyline | undefined;
            map.on('locationfound', (event: L.LocationEvent) => {
                currentPosition = event.latlng;
                if (!marker) {
                    marker = L.circleMarker(event.latlng, { radius: 7, color: '#fff', fillColor: '#2563eb', fillOpacity: 1 })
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
                    map.fitBounds(L.latLngBounds([...(points.length ? points : overview), event.latlng]), { padding: [24, 24], maxZoom: 19 });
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
    }, [place, image, markers, walkways, walkingLayer, hasPin, scrollWheelZoom, tracking]);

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
        if (walkingLayer.getBounds().isValid()) fitMap.current?.(false);
    }, [route, showRoute, showWalkways, walkways, walkingLayer]);

    if (!place.points.length && !markers.length && !walkways.length) return <p>No verified map position is available.</p>;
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
                        onClick={() => setShowWalkways(!showWalkways)}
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
                    {place.points.length > 0 && (
                        <span>
                            <i aria-hidden="true" className="bg-[#9f1239]" />
                            {place.points.length === 1 ? 'Selected location' : 'Approximate area'}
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
