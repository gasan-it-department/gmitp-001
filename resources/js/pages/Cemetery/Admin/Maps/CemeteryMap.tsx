import AppLayout from '@/layouts/App/AppLayout';
import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers3, LocateFixed, MapPin, Maximize } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import MapCompass from '../../Components/MapCompass';
import { CemeteryMapSearch, type MapArea, type MapTarget } from './CemeteryMapSearch';
import { WalkingNetworkEditor } from './WalkingNetworkEditor';
import './cemetery-map.css';
import { plotCaptureAccuracyGoal, readPlotLocation } from './plot-location-reading';
import {
    findWalkingRoute,
    nearbySketchVertex,
    sketchHit,
    walkwayPoints,
    type WalkingDraft,
    type WalkingMarker,
    type WalkingNetwork,
} from './walking-network';

type Point = [number, number];
type Location = {
    kind: string;
    section_id: string | null;
    block_id: string | null;
    plot_id: string | null;
    plot_label?: string;
    plot_block_id?: string;
    points: Point[];
    version: number;
};
type Background = {
    file_name: string | null;
    id: string;
    name: string;
    category: string;
    format: string;
    bounds: number[];
    features: GeoJSON.GeoJsonObject;
    url: string;
    active: boolean;
    local_only: boolean;
    attribution: string;
    version: number;
};
type Data = { targets: MapTarget[]; locations: Location[]; backgrounds: Background[] };
type MappingTarget = { id: string; label: string; is_apartment: boolean };
type Found = {
    plot_id: string;
    label: string;
    section_id: string | null;
    block_id: string;
    section_name: string | null;
    block_name: string | null;
    mapping_target: MappingTarget;
    points: Point[];
    precision: string;
    message: string;
    occupants: string[];
};
type CaptureTarget = { target: MappingTarget; version: number; replacing: boolean };
type Capture = CaptureTarget &
    (
        | { status: 'locating'; bestAccuracy?: number }
        | { status: 'failed'; error: string }
        | { status: 'ready'; reading: Point; point: Point; accuracy: number; pinConfirmed: boolean; replaceConfirmed: boolean }
    );
type WalkingLayers = { markers: L.LayerGroup; walkways: L.LayerGroup; route: L.LayerGroup; draft: L.LayerGroup };
const latLng = ([x, y]: Point): L.LatLngTuple => [y, x];
const color: Record<string, string> = { site: '#475569', section: '#2563eb', block: '#b45309', plot: '#9333ea' };
const layerLabels: Record<string, string> = { site: 'Site boundary', section: 'Sections', block: 'Blocks', plot: 'Plot pins' };
const allAreas: MapArea = { sectionId: '', blockId: '' };
const boundaryGroups = [
    { kind: 'site', label: 'Site boundary' },
    { kind: 'section', label: 'Section boundaries' },
    { kind: 'block', label: 'Block boundaries' },
];
const routeColor = '#15803d';

function walkingMarker(marker: WalkingMarker, group: L.LayerGroup, label = marker.label, permanent = marker.kind === 'gate', interactive = true) {
    const caption = document.createElement('span');
    caption.textContent = label;
    const point = L.circleMarker(latLng(marker.point), {
        radius: marker.kind === 'junction' ? 5 : 7,
        color: '#fff',
        weight: 2,
        fillColor: marker.kind === 'gate' ? '#0369a1' : '#0f766e',
        fillOpacity: 1,
        interactive,
    })
        .bindTooltip(caption, { permanent, direction: 'top', className: 'cemetery-walking-label' })
        .addTo(group);
    if (interactive) {
        const note = document.createElement('p');
        note.textContent = [label, marker.note].filter(Boolean).join(' · ');
        point.bindPopup(note);
    }
    return point;
}

function targetInArea(target: MapTarget, area: MapArea, targets: Map<string, MapTarget>): boolean {
    if (!area.sectionId || target.kind === 'site') return true;
    if (target.kind === 'section') return target.id === area.sectionId;
    if (target.kind === 'block') return target.parent_id === area.sectionId && (!area.blockId || target.id === area.blockId);

    const block = targets.get(target.parent_id ?? '');
    return block !== undefined && block.parent_id === area.sectionId && (!area.blockId || block.id === area.blockId);
}

function targetPath(target: MapTarget, targets: Map<string, MapTarget>): string {
    if (target.kind === 'site' || target.kind === 'section') return target.label;

    const parent = targets.get(target.parent_id ?? '');
    const section = target.kind === 'plot' ? targets.get(parent?.parent_id ?? '') : parent;
    return [section?.label, target.kind === 'plot' ? parent?.label : null, target.label].filter(Boolean).join(' / ');
}

export default function CemeteryMap({
    site,
    municipality,
    canManage,
}: {
    site: { id: string; name: string };
    municipality: { slug: string };
    canManage: boolean;
}) {
    const canvas = useRef<HTMLDivElement>(null);
    const mapPanel = useRef<HTMLElement>(null);
    const toolsPanel = useRef<HTMLElement>(null);
    const selectionPanel = useRef<HTMLDivElement>(null);
    const map = useRef<L.Map | null>(null);
    const layers = useRef<L.LayerGroup | null>(null);
    const gps = useRef<L.LayerGroup | null>(null);
    const captureLayer = useRef<L.LayerGroup | null>(null);
    const walkingLayers = useRef<WalkingLayers | null>(null);
    const captureHeading = useRef<HTMLHeadingElement>(null);
    const captureRequest = useRef(0);
    const captureReading = useRef<AbortController | null>(null);
    const locateRequest = useRef(0);
    const watch = useRef<number | null>(null);
    const fitted = useRef(false);
    const siteBounds = useRef<L.LatLngBounds | null>(null);
    const loaded = useRef(false);
    const [data, setData] = useState<Data>({ targets: [], locations: [], backgrounds: [] });
    const [area, setArea] = useState(allAreas);
    const [target, setTarget] = useState<MapTarget | null>(null);
    const [blockInventory, setBlockInventory] = useState<{ key: string; plots: MapTarget[]; failed?: boolean } | null>(null);
    const [blockRetry, setBlockRetry] = useState(0);
    const [editing, setEditing] = useState(false);
    const [pinToolsOpen, setPinToolsOpen] = useState(false);
    const [layersOpen, setLayersOpen] = useState(false);
    const [panelOpen, setPanelOpen] = useState(true);
    const [managedId, setManagedId] = useState('');
    const [mode, setMode] = useState<'view' | 'pin' | 'polygon'>('view');
    const [draft, setDraft] = useState<Point[]>([]);
    const [reason, setReason] = useState('');
    const [backgroundReason, setBackgroundReason] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [background, setBackground] = useState('none');
    const [fullResolutionId, setFullResolutionId] = useState<string | null>(null);
    const [references, setReferences] = useState<string[]>([]);
    const [visible, setVisible] = useState<Record<string, boolean>>({ site: true, section: true, block: true, plot: true });
    const [locationRevision, setLocationRevision] = useState(0);
    const [found, setFound] = useState<Found | null>(null);
    const [capture, setCapture] = useState<Capture | null>(null);
    const [fix, setFix] = useState<GeolocationCoordinates | null>(null);
    const [tracking, setTracking] = useState(false);
    const [cursor, setCursor] = useState<L.LatLng | null>(null);
    const [walkingNetwork, setWalkingNetwork] = useState<WalkingNetwork | null>(null);
    const [walkingDraft, setWalkingDraft] = useState<WalkingDraft | null>(null);
    const [walkingNotice, setWalkingNotice] = useState('');
    const [showLandmarks, setShowLandmarks] = useState(true);
    const [mapZoom, setMapZoom] = useState(6);
    const [showWalkways, setShowWalkways] = useState(false);
    const [showPath, setShowPath] = useState(false);
    const routePlotId = found?.mapping_target.id;
    const route = useMemo(
        () => (showPath && walkingNetwork && routePlotId ? findWalkingRoute(walkingNetwork, routePlotId) : null),
        [showPath, walkingNetwork, routePlotId],
    );
    const targetsById = useMemo(() => new Map(data.targets.map((target) => [target.id, target])), [data.targets]);
    const blockKey = `${municipality.slug}/${site.id}/${area.blockId}`;
    const inventory = area.blockId && blockInventory?.key === blockKey ? blockInventory : null;
    const boundaryOptions = useMemo(
        () =>
            data.targets
                .filter(
                    (record) => record.id === target?.id || ((record.kind !== 'block' || area.sectionId) && targetInArea(record, area, targetsById)),
                )
                .map((record) => ({ ...record, path: targetPath(record, targetsById) }))
                .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })),
        [area, data.targets, target, targetsById],
    );
    const selectedTarget = useMemo(() => (target ? { ...target, path: targetPath(target, targetsById) } : null), [target, targetsById]);
    const plotsInScope = useMemo(
        () =>
            (inventory?.plots ?? [])
                .map((record) => ({ ...record, path: targetPath(record, targetsById) }))
                .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })),
        [inventory, targetsById],
    );
    const linkingPlotAccess = walkingDraft?.kind === 'access';
    const plotScopeHint = !area.sectionId
        ? 'Select a section and block to see its lots and apartments.'
        : !area.blockId
          ? 'Select a block to see its lots and apartments.'
          : !linkingPlotAccess
            ? ''
            : !inventory
              ? 'Loading lots and apartments for this block...'
              : inventory.failed
                ? 'Could not load lots and apartments for this block.'
                : !plotsInScope.length
                  ? 'This block has no lots or apartments.'
                  : '';
    const selectedPin = found && selectedTarget?.kind === 'plot' && found.mapping_target.id === selectedTarget.id ? found : null;
    const base = `/api/cemetery-sites/${site.id}/map`;
    const url = (path = '') => `${base}${path}?municipality=${encodeURIComponent(municipality.slug)}`;
    const fail = (error: unknown) => {
        if (axios.isAxiosError(error)) {
            const errors = error.response?.data?.errors;
            setMessage(errors ? Object.values(errors).flat().join(' ') : error.response?.data?.message || error.message);
        } else setMessage(error instanceof Error ? error.message : 'Unable to complete this operation.');
    };
    const reload = async () => {
        const response = await axios.get(url());
        const next: Data = response.data.data;
        setData(next);
        if (!loaded.current) {
            setBackground(next.backgrounds.find((b) => b.active && b.format === 'image')?.id ?? 'none');
            setReferences(next.backgrounds.filter((b) => b.active && b.format === 'geojson').map((b) => b.id));
            loaded.current = true;
        }
        return next;
    };
    const stopCaptureReading = () => {
        captureRequest.current++;
        captureReading.current?.abort();
        captureReading.current = null;
    };
    const cancelCapture = () => {
        stopCaptureReading();
        setCapture(null);
    };
    const resetManualDraft = () => {
        setDraft([]);
        setMode('view');
        setReason('');
    };
    const updatePlotUrl = (plotId: string | null) => {
        const next = new URL(window.location.href);
        if (plotId) {
            next.searchParams.set('plot', plotId);
            next.searchParams.set('mode', 'edit-pin');
        } else {
            next.searchParams.delete('plot');
            next.searchParams.delete('mode');
        }
        if (next.href !== window.location.href) {
            router.replace({ url: next.pathname + next.search + next.hash, preserveState: true, preserveScroll: true });
        }
    };
    const editPlot = (result: Found) => {
        resetManualDraft();
        updatePlotUrl(result.plot_id);
        setArea(result.section_id ? { sectionId: result.section_id, blockId: result.block_id } : allAreas);
        setTarget({ id: result.mapping_target.id, kind: 'plot', label: result.mapping_target.label, parent_id: result.block_id });
        setEditing(true);
        setPanelOpen(true);
        setPinToolsOpen(true);
    };
    const focusStackedPanel = (panel: HTMLElement | null) => {
        const mapRect = mapPanel.current?.getBoundingClientRect();
        const toolsRect = toolsPanel.current?.getBoundingClientRect();
        if (!panel || !mapRect || !toolsRect || toolsRect.top < mapRect.bottom) return;

        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
    };
    const locate = async (id: string, editPin = false) => {
        const request = ++locateRequest.current;
        cancelCapture();
        setShowPath(false);
        setFound(null);
        try {
            const response = await axios.get(url(`/locate/${id}`));
            if (request !== locateRequest.current) return;
            const result: Found = response.data.data;
            setFound(result);
            if (editPin && canManage) editPlot(result);
            if (result.points.length)
                map.current?.fitBounds(L.latLngBounds(result.points.map(latLng)), { maxZoom: 21, padding: [50, 50], animate: false });
            return result;
        } catch (error) {
            if (request === locateRequest.current) fail(error);
        }
    };
    const stop = () => {
        if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
        watch.current = null;
        setTracking(false);
        setFix(null);
    };
    useEffect(() => {
        if (!canvas.current) return;
        fitted.current = false;
        loaded.current = false;
        setFound(null);
        setArea(allAreas);
        setTarget(null);
        setEditing(false);
        setPinToolsOpen(false);
        resetManualDraft();
        cancelCapture();
        map.current = L.map(canvas.current, { maxZoom: 23 }).setView([12.8, 122], 6);
        map.current.on('mousemove', (event: L.LeafletMouseEvent) => setCursor(event.latlng));
        map.current.on('mouseout', () => setCursor(null));
        map.current.on('zoomend', () => setMapZoom(map.current?.getZoom() ?? 6));
        const resize = new ResizeObserver(() => map.current?.invalidateSize({ pan: false }));
        resize.observe(canvas.current);
        layers.current = L.layerGroup().addTo(map.current);
        gps.current = L.layerGroup().addTo(map.current);
        captureLayer.current = L.layerGroup().addTo(map.current);
        walkingLayers.current = {
            markers: L.layerGroup().addTo(map.current),
            walkways: L.layerGroup().addTo(map.current),
            route: L.layerGroup().addTo(map.current),
            draft: L.layerGroup().addTo(map.current),
        };
        void reload().catch(fail);
        const params = new URLSearchParams(window.location.search);
        const plot = params.get('plot');
        if (plot) void locate(plot, params.get('mode') === 'edit-pin');
        const hidden = () => {
            if (document.hidden) {
                stop();
                if (captureReading.current) cancelCapture();
            }
        };
        document.addEventListener('visibilitychange', hidden);
        return () => {
            stopCaptureReading();
            locateRequest.current++;
            resize.disconnect();
            stop();
            document.removeEventListener('visibilitychange', hidden);
            map.current?.remove();
            map.current = null;
            walkingLayers.current = null;
        };
    }, [site.id]);
    useEffect(() => {
        if (!editing || !canManage || !linkingPlotAccess || !area.blockId) return;
        const request = new AbortController();
        setBlockInventory(null);
        axios
            .get<{ data: MapTarget[] }>(url(`/blocks/${area.blockId}/targets`), { signal: request.signal })
            .then(({ data }) => {
                if (!request.signal.aborted) setBlockInventory({ key: blockKey, plots: data.data });
            })
            .catch(() => {
                if (!request.signal.aborted) setBlockInventory({ key: blockKey, plots: [], failed: true });
            });
        return () => request.abort();
    }, [blockKey, area.blockId, editing, canManage, linkingPlotAccess, blockRetry]);
    useEffect(() => {
        const request = new AbortController();
        setWalkingNetwork(null);
        setWalkingDraft(null);
        setShowPath(false);
        setWalkingNotice('Loading the walking map...');
        axios
            .get<{ data: WalkingNetwork }>(url('/walking-network'), { signal: request.signal })
            .then(({ data }) => {
                if (request.signal.aborted) return;
                setWalkingNetwork(data.data);
                setWalkingNotice('');
            })
            .catch(() => {
                if (!request.signal.aborted) setWalkingNotice('Could not load the walking map. Refresh this page to try again.');
            });
        return () => request.abort();
    }, [site.id, municipality.slug]);
    const captureActive = capture !== null;
    const captureReady = capture?.status === 'ready';
    const captureNeedsReview = captureReady && capture.accuracy > plotCaptureAccuracyGoal;
    const captureCanSave = captureReady && (!captureNeedsReview || capture.pinConfirmed) && (!capture.replacing || capture.replaceConfirmed);
    useEffect(() => {
        if (!captureActive) return;
        captureHeading.current?.focus({ preventScroll: true });
        captureHeading.current?.scrollIntoView({ block: 'nearest' });
    }, [captureActive]);
    useEffect(() => {
        const click = (e: L.LeafletMouseEvent) => {
            if (!canManage || busy) return;
            const point: Point = [e.latlng.lng, e.latlng.lat];
            if (captureActive) {
                if (captureReady) setCapture((previous) => (previous?.status === 'ready' ? { ...previous, point, pinConfirmed: false } : previous));
                return;
            }
            if (walkingDraft?.kind === 'sketch' && walkingNetwork && map.current) {
                const view = map.current;
                if (walkingDraft.candidate || walkingDraft.pending || walkingDraft.vertices.length >= 130) return;
                const hit = sketchHit(point, walkingNetwork, walkingDraft.vertices, (p) => view.latLngToContainerPoint(latLng(p)));
                setWalkingDraft(
                    hit.split
                        ? { ...walkingDraft, pending: hit, raw: point, error: undefined }
                        : { ...walkingDraft, vertices: [...walkingDraft.vertices, hit], error: undefined },
                );
                return;
            }
            if (walkingDraft) {
                setWalkingDraft((current) => {
                    if (current?.kind === 'marker') return { ...current, point };
                    if (current?.kind === 'walkway' && current.startId && current.endId && current.points.length < 128) {
                        return { ...current, points: [...current.points, point], checked: false };
                    }
                    return current;
                });
                return;
            }
            if (!selectedTarget || mode === 'view') return;
            setDraft((previous) => (mode === 'pin' ? [point] : [...previous, point]));
        };
        map.current?.on('click', click);
        return () => {
            map.current?.off('click', click);
        };
    }, [site.id, mode, selectedTarget, canManage, busy, captureActive, captureReady, walkingDraft, walkingNetwork]);
    useEffect(() => {
        const group = layers.current;
        if (!group || !map.current) return;
        group.clearLayers();
        const selected = data.backgrounds.find((b) => b.id === background);
        for (const reference of data.backgrounds.filter((b) => b.format === 'geojson' && references.includes(b.id) && b.id !== background)) {
            L.geoJSON(reference.features, { style: { color: '#64748b', weight: 2, fillOpacity: 0.05 } }).addTo(group);
        }
        if (selected) {
            if (selected.format === 'image') {
                const [w, s, e, n] = selected.bounds;
                const imageUrl = new URL(selected.url, window.location.origin);
                imageUrl.searchParams.set('municipality', municipality.slug);
                if (fullResolutionId === selected.id) imageUrl.searchParams.set('full_resolution', '1');
                L.imageOverlay(
                    imageUrl.href,
                    [
                        [s, w],
                        [n, e],
                    ],
                    { attribution: selected.attribution },
                ).addTo(group);
            } else L.geoJSON(selected.features, { style: { color: '#64748b', weight: 1, fillOpacity: 0.08 } }).addTo(group);
        }
        const points: L.LatLngTuple[] = walkingNetwork?.markers.map((marker) => latLng(marker.point)) ?? [];
        for (const reference of data.backgrounds.filter((b) => b.format === 'geojson' && (references.includes(b.id) || b.id === background))) {
            const referenceBounds = L.geoJSON(reference.features).getBounds();
            if (referenceBounds.isValid()) {
                const sw = referenceBounds.getSouthWest();
                const ne = referenceBounds.getNorthEast();
                points.push([sw.lat, sw.lng], [ne.lat, ne.lng]);
            }
        }
        for (const location of data.locations) {
            points.push(...location.points.map(latLng));
            if (!visible[location.kind] || !location.points.length) continue;
            const id = location.plot_id || location.block_id || location.section_id || site.id;
            const target =
                targetsById.get(id) ??
                (location.plot_label ? { id, kind: 'plot', label: location.plot_label, parent_id: location.plot_block_id ?? null } : undefined);
            const shape =
                location.points.length === 1
                    ? L.circleMarker(latLng(location.points[0]), { radius: 6, color: color[location.kind] })
                    : L.polygon(location.points.map(latLng), { color: color[location.kind], weight: 2, fillOpacity: 0.12 });
            const label = document.createElement('span');
            label.textContent = `${location.kind}: ${target ? targetPath(target, targetsById) : id}`;
            shape.bindTooltip(label).addTo(group);
        }
        if (draft.length && !captureActive) {
            L.polyline(draft.map(latLng), { color: '#dc2626', dashArray: '5 5' }).addTo(group);
            draft.forEach((p, index) => {
                L.marker(latLng(p), {
                    draggable: true,
                    icon: L.divIcon({ className: 'rounded-full border-2 border-white bg-red-600', iconSize: [14, 14], iconAnchor: [7, 7] }),
                })
                    .on('dragend', (event: L.DragEndEvent) => {
                        const position = (event.target as L.Marker).getLatLng();
                        setDraft((previous) => previous.map((point, i) => (i === index ? [position.lng, position.lat] : point)));
                    })
                    .addTo(group);
            });
        }
        if (found?.points.length) {
            if (found.points.length === 1) L.circleMarker(latLng(found.points[0]), { radius: 12, color: '#dc2626', weight: 4 }).addTo(group);
            else L.polygon(found.points.map(latLng), { color: '#dc2626', weight: 4, fillOpacity: 0.08 }).addTo(group);
        }
        if (selected?.format === 'image') {
            const [w, s, e, n] = selected.bounds;
            points.push([s, w], [n, e]);
        }
        siteBounds.current = points.length ? L.latLngBounds(points) : null;
        if (!fitted.current && siteBounds.current) {
            if (!found?.points.length) map.current.fitBounds(siteBounds.current, { padding: [25, 25], maxZoom: 20, animate: false });
            fitted.current = true;
        }
    }, [data, visible, background, fullResolutionId, draft, found, references, captureActive, targetsById, walkingNetwork]);
    useEffect(() => {
        gps.current?.clearLayers();
        if (!fix || !gps.current) return;
        const position: L.LatLngTuple = [fix.latitude, fix.longitude];
        L.circle(position, { radius: fix.accuracy, color: '#0284c7', fillOpacity: 0.12 }).addTo(gps.current);
        L.circleMarker(position, { radius: 7, color: '#0284c7' }).addTo(gps.current);
        if (!showPath && found?.precision === 'plot' && found.points.length === 1)
            L.polyline([position, latLng(found.points[0])], { color: '#0284c7', dashArray: '6 8', className: 'cemetery-direct-line' }).addTo(
                gps.current,
            );
    }, [fix, found, showPath]);
    useEffect(() => {
        const groups = walkingLayers.current;
        if (!groups) return;
        Object.values(groups).forEach((group) => group.clearLayers());
        if (!walkingNetwork) return;
        const markers = new Map(walkingNetwork.markers.map((marker) => [marker.id, marker]));
        const editing = walkingDraft !== null;
        const occupied: DOMRect[] = [];
        const reserveLabel = (point: L.CircleMarker) => {
            const rect = point.getTooltip()?.getElement()?.getBoundingClientRect();
            if (rect) occupied.push(rect);
        };
        if (showWalkways || editing) {
            for (const walkway of walkingNetwork.walkways) {
                if (walkingDraft?.kind === 'walkway' && walkway.id === walkingDraft.id) continue;
                L.polyline(walkwayPoints(walkway, markers).map(latLng), {
                    color: '#0f766e',
                    weight: 3,
                    opacity: 0.65,
                    interactive: false,
                    className: 'cemetery-walkway-line',
                }).addTo(groups.walkways);
            }
        }
        if (route) {
            if (route.points.length > 1)
                L.polyline(route.points.map(latLng), { color: routeColor, weight: 6, interactive: false, className: 'cemetery-walking-route' }).addTo(
                    groups.route,
                );
            reserveLabel(walkingMarker(route.gate, groups.route, `Start: ${route.gate.label}`, true));
            if (route.access.id !== route.gate.id) reserveLabel(walkingMarker(route.access, groups.route, `Access: ${route.access.label}`, true));
        }
        if (showLandmarks || editing) {
            // Reserve the gate first; other labels yield when space is tight.
            const ordered = [...walkingNetwork.markers].sort((a, b) => Number(b.kind === 'gate') - Number(a.kind === 'gate'));
            for (const marker of ordered) {
                if (marker.id === route?.gate.id || marker.id === route?.access.id) continue;
                if (walkingDraft?.kind === 'marker' && marker.id === walkingDraft.id) continue;
                const mandatory = editing || marker.kind === 'gate';
                const automatic = !mandatory && marker.kind === 'landmark' && mapZoom >= 18;
                const point = walkingMarker(marker, groups.markers, marker.label, mandatory || automatic, !editing);
                if (mandatory) reserveLabel(point);
                if (!automatic) continue;
                const tooltip = point.getTooltip();
                const rect = tooltip?.getElement()?.getBoundingClientRect();
                if (!rect || !tooltip) continue;
                if (occupied.some((r) => rect.left < r.right + 4 && rect.right > r.left - 4 && rect.top < r.bottom + 4 && rect.bottom > r.top - 4)) {
                    const content = tooltip.getContent();
                    if (content) point.unbindTooltip().bindTooltip(content, { direction: 'top', className: 'cemetery-walking-label' });
                } else occupied.push(rect);
            }
        }
        if (walkingDraft?.kind === 'sketch') {
            const vertices = walkingDraft.pending ? [...walkingDraft.vertices, walkingDraft.pending] : walkingDraft.vertices;
            if (vertices.length)
                L.polyline(
                    vertices.map((v) => latLng(v.point)),
                    { color: '#b45309', weight: 4, interactive: false },
                ).addTo(groups.draft);
            for (const v of vertices)
                L.circleMarker(latLng(v.point), { radius: v.reuseIndex === undefined ? 4 : 7, color: '#b45309', interactive: false }).addTo(
                    groups.draft,
                );
        }
        if (walkingDraft?.kind === 'marker' && walkingDraft.point)
            L.circleMarker(latLng(walkingDraft.point), { color: '#b45309', radius: 8, interactive: false }).addTo(groups.draft);
        if (walkingDraft?.kind === 'walkway') {
            const { startId, endId, points } = walkingDraft;
            const draftPoints = walkwayPoints({ start_id: startId, end_id: endId, points }, markers);
            if (draftPoints.length) {
                const line = L.polyline(draftPoints.map(latLng), { color: '#b45309', weight: 4, dashArray: '5 5', interactive: false }).addTo(
                    groups.draft,
                );
                const icon = L.divIcon({
                    className: 'cemetery-walkway-bend grid place-items-center',
                    html: '<span class="size-3.5 rounded-full border-2 border-white bg-amber-700 shadow"></span>',
                    iconSize: [32, 32],
                    iconAnchor: [16, 16],
                });
                points.forEach((point, index) => {
                    const handle = L.marker(latLng(point), {
                        icon,
                        draggable: !busy,
                        title: `Drag bend ${index + 1}`,
                        bubblingMouseEvents: false,
                    }).addTo(groups.draft);
                    handle.on('drag', () => {
                        const preview = draftPoints.map(latLng);
                        const { lat, lng } = handle.getLatLng();
                        preview[index + 1] = [lat, lng];
                        line.setLatLngs(preview);
                    });
                    handle.on('dragend', () => {
                        const { lat, lng } = handle.getLatLng();
                        setWalkingDraft((current) =>
                            current?.kind === 'walkway' && current.id === walkingDraft.id
                                ? { ...current, checked: false, points: current.points.map((old, i): Point => (i === index ? [lng, lat] : old)) }
                                : current,
                        );
                    });
                });
            }
        }
    }, [walkingNetwork, walkingDraft, route, showLandmarks, showWalkways, mapZoom, busy]);
    useEffect(() => {
        const view = map.current;
        if (!view || walkingDraft?.kind !== 'sketch' || walkingDraft.candidate || walkingDraft.pending) return;
        const ring = L.circleMarker([0, 0], {
            radius: 10,
            color: '#b45309',
            weight: 3,
            fill: false,
            interactive: false,
            className: 'cemetery-snap-target',
        });
        const clear = () => {
            ring.remove();
        };
        const hover = (event: L.LeafletMouseEvent) => {
            const index = nearbySketchVertex([event.latlng.lng, event.latlng.lat], walkingDraft.vertices, (p) =>
                view.latLngToContainerPoint(latLng(p)),
            );
            if (index === undefined) clear();
            else ring.setLatLng(latLng(walkingDraft.vertices[index].point)).addTo(view);
        };
        view.on('mousemove', hover).on('mouseout zoomstart', clear);
        return () => {
            view.off('mousemove', hover).off('mouseout zoomstart', clear);
            clear();
        };
    }, [walkingDraft]);
    useEffect(() => {
        if (route) map.current?.fitBounds(L.latLngBounds(route.points.map(latLng)), { padding: [45, 45], maxZoom: 22, animate: false });
    }, [route]);
    useEffect(() => {
        const group = captureLayer.current;
        group?.clearLayers();
        if (!group || capture?.status !== 'ready') return;
        // The accuracy circle belongs to the original device reading, not the adjusted pin.
        L.circle(latLng(capture.reading), {
            radius: capture.accuracy,
            color: '#0284c7',
            fillOpacity: 0.12,
            interactive: false,
            className: 'cemetery-capture-accuracy',
        }).addTo(group);
        L.marker(latLng(capture.point), {
            draggable: !busy,
            title: 'Proposed plot location',
            icon: L.divIcon({ className: 'cemetery-capture-pin', iconSize: [20, 20], iconAnchor: [10, 10] }),
        })
            .on('dragend', (event: L.DragEndEvent) => {
                const p = (event.target as L.Marker).getLatLng();
                setCapture((previous) => (previous?.status === 'ready' ? { ...previous, point: [p.lng, p.lat], pinConfirmed: false } : previous));
            })
            .addTo(group);
    }, [capture, busy]);

    const readCurrentLocation = ({ target, version, replacing }: CaptureTarget) => {
        stopCaptureReading();
        const request = captureRequest.current;
        const pending: CaptureTarget = { target, version, replacing };
        setCapture({ ...pending, status: 'locating' });
        if (!navigator.geolocation) {
            setCapture({ ...pending, status: 'failed', error: 'Location is unavailable. You can still use Place pin in Map setup.' });
            return;
        }
        const controller = new AbortController();
        captureReading.current = controller;
        readPlotLocation(navigator.geolocation, controller.signal, {
            onImprove: (bestAccuracy) => {
                if (captureRequest.current === request) setCapture({ ...pending, status: 'locating', bestAccuracy });
            },
            onFix: (coords) => {
                if (captureRequest.current !== request) return;
                captureReading.current = null;
                const point: Point = [coords.longitude, coords.latitude];
                setCapture({ ...pending, status: 'ready', reading: point, point, accuracy: coords.accuracy, pinConfirmed: false, replaceConfirmed: false });
                const view = map.current;
                if (!view) return;
                const center = L.latLng(coords.latitude, coords.longitude);
                const bounds = center.toBounds(Math.max(32, coords.accuracy * 2));
                const showReading = () => {
                    if (captureRequest.current === request) view.fitBounds(bounds, { maxZoom: 22, padding: [20, 20], animate: false });
                };
                showReading();
                // Leaflet can ignore fitBounds during an in-progress zoom.
                if (view.getCenter().distanceTo(center) > 1) view.once('zoomend', showReading);
            },
            onError: (permissionDenied) => {
                if (captureRequest.current !== request) return;
                captureReading.current = null;
                const error = permissionDenied
                    ? 'Location permission was denied. Allow it in your browser or use Place pin in Map setup.'
                    : 'Could not get a location reading. Try again from an open area or use Place pin in Map setup.';
                setCapture({ ...pending, status: 'failed', error });
            },
        });
    };
    const startCapture = () => {
        if (!canManage || !found || !loaded.current || captureActive || busy || walkingDraft) return;
        if (editing && !canDiscardDraft()) return;
        if (editing) resetManualDraft();
        const target = found.mapping_target;
        const saved = data.locations.find((location) => location.kind === 'plot' && location.plot_id === target.id);
        stop();
        setShowPath(false);
        setMessage('');
        readCurrentLocation({ target, version: saved?.version ?? 0, replacing: Boolean(saved?.points.length) });
    };
    const saveCapture = async () => {
        if (!canManage || capture?.status !== 'ready' || !found || busy || !captureCanSave) return;
        const { target, point, reading, accuracy, version } = capture;
        const adjusted = point[0] !== reading[0] || point[1] !== reading[1];
        setBusy(true);
        try {
            const response = await axios.put(url('/location'), {
                kind: 'plot',
                target_id: target.id,
                points: [point],
                version,
                reason: `On-site location capture. Device-reported accuracy: ${Math.ceil(accuracy)} m.${adjusted ? ' Pin adjusted on the map.' : ''}`,
            });
            const saved: Location = response.data.data;
            setData((previous) => ({
                ...previous,
                locations: [
                    ...previous.locations.filter((location) => location.plot_id !== target.id),
                    {
                        ...saved,
                        plot_label: target.label,
                        plot_block_id: found.block_id,
                    },
                ],
            }));
            setLocationRevision((revision) => revision + 1);
            setFound({
                ...found,
                points: saved.points,
                precision: 'plot',
                message: target.is_apartment
                    ? 'Apartment building location. Use the floor/row/niche label.'
                    : 'Plot location. Use the grave marker to confirm.',
            });
            cancelCapture();
            setMessage(`Location saved for ${target.label}. No interment records were changed.`);
        } catch (error) {
            if (axios.isAxiosError(error) && error.response?.status === 409) {
                cancelCapture();
                await reload().catch(fail);
                setLocationRevision((revision) => revision + 1);
                await locate(found.plot_id);
                setMessage('This plot pin changed while you were working. Review the latest pin before capturing again.');
            } else fail(error);
        } finally {
            setBusy(false);
        }
    };
    const canDiscardDraft = () => !draft.length || confirm(`Discard the unsaved location for ${selectedTarget?.path ?? 'the selected record'}?`);
    const choosePlot = () => {
        if (!canDiscardDraft()) return;
        updatePlotUrl(null);
        resetManualDraft();
        locateRequest.current++;
        setTarget(null);
        setFound(null);
        setEditing(false);
        setPanelOpen(true);
    };
    const selectOnlyBlock = (nextArea: MapArea) => {
        if (!nextArea.sectionId || nextArea.blockId) return nextArea;
        const blocks = data.targets.filter((record) => record.kind === 'block' && record.parent_id === nextArea.sectionId);
        return blocks.length === 1 ? { ...nextArea, blockId: blocks[0].id } : nextArea;
    };
    const changeArea = (requestedArea: MapArea) => {
        if (busy || captureActive) return false;
        const nextArea = editing && requestedArea.sectionId !== area.sectionId ? selectOnlyBlock(requestedArea) : requestedArea;
        if (walkingDraft?.kind === 'access' && walkingDraft.plotId && area.blockId !== nextArea.blockId) {
            setWalkingNotice('Save or cancel the plot access edit before switching to a different area.');
            return false;
        }
        if (target && target.kind !== 'plot' && !targetInArea(target, nextArea, targetsById)) {
            if (!canDiscardDraft()) return false;
            setTarget(null);
            resetManualDraft();
        }
        setArea(nextArea);
        return true;
    };
    const editWalking = (next: WalkingDraft | null) => {
        if (next && !walkingDraft) {
            if (!canDiscardDraft()) return;
            resetManualDraft();
            setShowPath(false);
        }
        setWalkingNotice('');
        setWalkingDraft(next);
    };
    const saveWalking = async (candidate: WalkingNetwork, changeReason: string) => {
        if (!canManage || !walkingDraft || busy || captureActive) return;
        setBusy(true);
        setWalkingNotice('');
        try {
            const { data } = await axios.put<{ data: WalkingNetwork }>(url('/walking-network'), { ...candidate, reason: changeReason });
            setWalkingNetwork(data.data);
            setWalkingDraft(null);
            setWalkingNotice('Walking map updated.');
        } catch (error) {
            setWalkingNotice(
                axios.isAxiosError(error) ? (error.response?.data?.message ?? 'Unable to save the walking map.') : 'Unable to save the walking map.',
            );
        } finally {
            setBusy(false);
        }
    };
    const selectedBackground = data.backgrounds.find((item) => item.id === managedId);
    const mappedCount = data.locations.filter((location) => location.points.length).length;
    const existing = data.locations.find(
        (l) => l.kind === selectedTarget?.kind && (l.plot_id || l.block_id || l.section_id || site.id) === selectedTarget?.id,
    );
    const hasDraft = draft.length > 0;
    const hasSavedLocation = Boolean(existing?.points.length);
    const save = async (remove = false) => {
        if (!canManage || !selectedTarget || busy || captureActive || walkingDraft) return;
        setBusy(true);
        try {
            await axios.request({
                url: url('/location'),
                method: remove ? 'delete' : 'put',
                data: { kind: selectedTarget.kind, target_id: selectedTarget.id, points: draft, version: existing?.version || 0, reason },
            });
            await reload();
            if (selectedTarget.kind === 'plot') setLocationRevision((revision) => revision + 1);
            if (selectedPin) await locate(selectedPin.plot_id);
            resetManualDraft();
            setMessage(`Location ${remove ? 'unlinked' : 'saved'} for ${selectedTarget.path}. Cemetery records were not changed.`);
        } catch (error) {
            fail(error);
        } finally {
            setBusy(false);
        }
    };
    return (
        <AppLayout>
            <Head title={`${site.name} map`} />
            <div className="cemetery-map-workspace">
                <header className="cemetery-map-heading">
                    <Link href={`/${municipality.slug}/cemetery/admin/sites/${site.id}`} className="cemetery-map-back">
                        <span aria-hidden="true">&larr;</span> Back to site
                    </Link>
                    <div className="space-y-1">
                        <h1>Find a place. Remember a life.</h1>
                        <p>{site.name}</p>
                    </div>
                </header>
                <p className="cemetery-map-notice">
                    Draft locations require staff verification. A dashed GPS connector is a straight line, not a walking route.
                </p>
                {message && (
                    <p role="status" className="rounded border bg-amber-50 p-3 text-slate-900">
                        {message}
                    </p>
                )}
                <nav aria-label="Map workspace" className="cemetery-map-toolbar">
                    <div role="group" aria-label="Workspace mode" className="cemetery-map-modes">
                        {['Find a grave', ...(canManage ? ['Edit map'] : [])].map((label, i) => (
                            <button
                                type="button"
                                key={label}
                                aria-pressed={editing === Boolean(i)}
                                disabled={busy || captureActive || walkingDraft !== null}
                                className="cemetery-map-button"
                                onClick={() => {
                                    if (editing !== Boolean(i)) {
                                        if (!canDiscardDraft()) return;
                                        resetManualDraft();
                                        if (i) setArea(selectOnlyBlock(area));
                                        else {
                                            setTarget(null);
                                            updatePlotUrl(null);
                                        }
                                        setEditing(Boolean(i));
                                        setPanelOpen(true);
                                    }
                                    if (!i) focusStackedPanel(toolsPanel.current);
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <div role="group" aria-label="Map view" className="cemetery-map-view-actions">
                        <button
                            type="button"
                            className="cemetery-map-button inline-flex items-center justify-center gap-1.5"
                            aria-expanded={layersOpen}
                            aria-controls="cemetery-map-layers"
                            onClick={() => setLayersOpen(!layersOpen)}
                        >
                            <Layers3 aria-hidden="true" size={15} />
                            Layers
                        </button>
                        <button
                            type="button"
                            className="cemetery-map-button inline-flex items-center justify-center gap-1.5"
                            onClick={() => {
                                if (siteBounds.current)
                                    map.current?.fitBounds(siteBounds.current, { padding: [25, 25], maxZoom: 20, animate: false });
                                else map.current?.setView([12.8, 122], 6);
                            }}
                        >
                            <Maximize aria-hidden="true" size={15} />
                            Fit map
                        </button>
                    </div>
                </nav>
                {layersOpen && (
                    <div id="cemetery-map-layers" className="cemetery-map-layers">
                        <section className="cemetery-map-layer-group">
                            <label className="cemetery-map-background-field">
                                Background image
                                <select value={background} onChange={(e) => setBackground(e.target.value)}>
                                    <option value="none">Blank geographic canvas</option>
                                    {data.backgrounds
                                        .filter((b) => b.format === 'image' && (b.active || canManage))
                                        .map((b) => (
                                            <option key={b.id} value={b.id}>
                                                {b.category}: {b.name}
                                                {b.active ? '' : ' (draft preview)'}
                                            </option>
                                        ))}
                                </select>
                            </label>
                            {data.backgrounds.some((b) => b.id === background && b.format === 'image') && (
                                <label className="cemetery-map-layer-option">
                                    <input
                                        type="checkbox"
                                        checked={fullResolutionId === background}
                                        onChange={(event) => setFullResolutionId(event.target.checked ? background : null)}
                                    />
                                    <span>Load full-resolution image</span>
                                </label>
                            )}
                            <p>Changing the background does not change saved coordinates.</p>
                            {data.backgrounds.find((b) => b.id === background)?.local_only && (
                                <p className="text-sm">Local reference only. Not approved for public use.</p>
                            )}
                            {data.backgrounds
                                .filter((b) => b.format === 'geojson')
                                .map((b) => (
                                    <label className="cemetery-map-layer-option" key={b.id}>
                                        <input
                                            type="checkbox"
                                            checked={references.includes(b.id)}
                                            onChange={(e) => setReferences((v) => (e.target.checked ? [...v, b.id] : v.filter((id) => id !== b.id)))}
                                        />
                                        <span>
                                            Boundary guide: {b.name}
                                            <small>
                                                {b.active ? 'Active' : 'Draft'}
                                                {b.local_only ? ' · Local use only' : ''}
                                            </small>
                                        </span>
                                    </label>
                                ))}
                        </section>
                        <section className="cemetery-map-layer-group">
                            <h2>Saved map layers</h2>
                            <div className="cemetery-map-layer-options">
                                {Object.keys(visible).map((kind) => (
                                    <label className="cemetery-map-layer-option" key={kind}>
                                        <input
                                            type="checkbox"
                                            checked={visible[kind]}
                                            onChange={(e) => setVisible((v) => ({ ...v, [kind]: e.target.checked }))}
                                        />
                                        {layerLabels[kind]}
                                    </label>
                                ))}
                                <label className="cemetery-map-layer-option">
                                    <input type="checkbox" checked={showLandmarks} onChange={(event) => setShowLandmarks(event.target.checked)} />
                                    Entrances &amp; Landmarks
                                </label>
                                {canManage && (
                                    <label className="cemetery-map-layer-option">
                                        <input type="checkbox" checked={showWalkways} onChange={(event) => setShowWalkways(event.target.checked)} />
                                        Show Walkways
                                    </label>
                                )}
                            </div>
                        </section>
                    </div>
                )}
                <div className={captureActive ? 'cemetery-map-layout cemetery-map-layout--capturing' : 'cemetery-map-layout'}>
                    <aside ref={toolsPanel} tabIndex={-1} aria-label="Map tools" className="cemetery-map-tools">
                        <CemeteryMapSearch
                            areaOnly={editing}
                            hidden={editing && selectedTarget?.kind === 'plot' && !linkingPlotAccess}
                            key={site.id}
                            endpoint={url('/search')}
                            targets={data.targets}
                            area={area}
                            onAreaChange={changeArea}
                            disabled={busy || captureActive}
                            locationRevision={locationRevision}
                            onClearSelection={() => {
                                if (editing) return;
                                locateRequest.current++;
                                setFound(null);
                            }}
                            onSelect={async (id) => {
                                const result = await locate(id);
                                if (result) focusStackedPanel(result.points.length ? mapPanel.current : selectionPanel.current);
                            }}
                        />
                        {editing && (
                            <button type="button" className="map-panel-toggle" aria-expanded={panelOpen} onClick={() => setPanelOpen(!panelOpen)}>
                                {panelOpen ? 'Hide' : 'Show'} editing tools
                            </button>
                        )}
                        <div className={'map-task-body ' + (editing && !panelOpen ? 'map-task-collapsed' : '')}>
                            {!editing && (
                                <div
                                    ref={selectionPanel}
                                    tabIndex={-1}
                                    className="cemetery-map-selection"
                                    data-selected={Boolean(found)}
                                    aria-live="polite"
                                >
                                    {found ? (
                                        <>
                                            <strong className="block text-base wrap-anywhere">{found.label}</strong>
                                            {(found.section_name || found.block_name) && (
                                                <p className="wrap-anywhere">{[found.section_name, found.block_name].filter(Boolean).join(' / ')}</p>
                                            )}
                                            <p className="cemetery-map-selection-status" data-precision={found.precision}>
                                                <MapPin aria-hidden="true" className="shrink-0" size={16} />
                                                <span>{found.message}</span>
                                            </p>
                                            {found.occupants.length > 0 && (
                                                <p className="wrap-anywhere">
                                                    <span className="block font-semibold">Interred here</span>
                                                    {found.occupants.join(', ')}
                                                </p>
                                            )}
                                            {canManage && (
                                                <div className="mt-3">
                                                    <div role="group" aria-label="Plot pin actions" className="grid grid-cols-2 gap-2">
                                                        <button
                                                            type="button"
                                                            className="min-h-11 bg-blue-700"
                                                            onClick={() => {
                                                                editPlot(found);
                                                                focusStackedPanel(toolsPanel.current);
                                                            }}
                                                        >
                                                            Edit plot pin
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="min-h-11"
                                                            disabled={!loaded.current || captureActive || busy || walkingDraft !== null}
                                                            aria-describedby="cemetery-map-capture-hint"
                                                            onClick={startCapture}
                                                        >
                                                            Capture Plot Location
                                                        </button>
                                                    </div>
                                                    <p id="cemetery-map-capture-hint">Confirm the record against the grave marker before using GPS.</p>
                                                </div>
                                            )}
                                            <label className="cemetery-map-selection-path flex items-center gap-2">
                                                <input
                                                    className="size-4 shrink-0"
                                                    type="checkbox"
                                                    checked={showPath}
                                                    disabled={busy || captureActive || walkingDraft !== null}
                                                    onChange={(event) => setShowPath(event.target.checked)}
                                                />
                                                Show Path
                                            </label>
                                            {showPath && (
                                                <p role="status">
                                                    {route
                                                        ? route.gate.id === route.access.id
                                                            ? `Plot access is at ${route.gate.label}.`
                                                            : `Follow the solid green line from ${route.gate.label} to ${route.access.label}. The plot pin marks the destination, not the end of the walkway.`
                                                        : walkingNetwork
                                                          ? 'No connected walking route from Main Gate to this plot yet.'
                                                          : walkingNotice}
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <p>Choose a result to see its map location.</p>
                                    )}
                                </div>
                            )}
                            {!editing && (
                                <section className="cemetery-map-section cemetery-map-location" aria-labelledby="cemetery-map-location-heading">
                                    <h2 id="cemetery-map-location-heading">Your position</h2>
                                    <button
                                        type="button"
                                        className="inline-flex min-h-11 items-center justify-center gap-2"
                                        disabled={captureActive}
                                        onClick={() => {
                                            if (tracking) {
                                                stop();
                                                return;
                                            }
                                            if (!navigator.geolocation) {
                                                setMessage('Location is unavailable in this browser.');
                                                return;
                                            }
                                            setTracking(true);
                                            watch.current = navigator.geolocation.watchPosition(
                                                (p) => {
                                                    setFix(p.coords);
                                                    map.current?.panTo([p.coords.latitude, p.coords.longitude]);
                                                },
                                                (e) => {
                                                    setMessage(e.message);
                                                    if (e.code === 1) stop();
                                                    else setFix(null);
                                                },
                                                { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
                                            );
                                        }}
                                    >
                                        <LocateFixed aria-hidden="true" size={16} />
                                        {tracking ? 'Stop tracking' : 'My location'}
                                    </button>
                                    {fix && (
                                        <p className="text-sm">Reported accuracy: {Math.round(fix.accuracy)} m. Location stays in this browser.</p>
                                    )}
                                    {!tracking && <p>Tracking is off. Your position is not saved.</p>}
                                </section>
                            )}
                            {canManage && editing && (
                                <>
                                    {target?.kind !== 'plot' && (
                                        <section className="cemetery-map-section">
                                            <h2>Map a plot</h2>
                                            <p>Choose a lot or apartment from the search results, or use the map shortcut from its profile.</p>
                                            <button
                                                type="button"
                                                className="cemetery-map-button min-h-11"
                                                disabled={busy || captureActive || !!walkingDraft}
                                                onClick={choosePlot}
                                            >
                                                Choose plot
                                            </button>
                                        </section>
                                    )}
                                    <details
                                        name="edit-map-tool"
                                        className="cemetery-map-section space-y-2"
                                        open={pinToolsOpen}
                                        onToggle={(event) => setPinToolsOpen(event.currentTarget.open)}
                                    >
                                        <summary>{target?.kind === 'plot' ? 'Map selected plot' : 'Draw boundaries'}</summary>
                                        <fieldset className="min-w-0 space-y-3" disabled={captureActive || busy || walkingDraft !== null}>
                                            {selectedTarget?.kind === 'plot' ? (
                                                <div
                                                    aria-label="Selected plot"
                                                    role="group"
                                                    className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/60 p-3 wrap-anywhere"
                                                >
                                                    <p className="text-xs font-semibold tracking-wide uppercase">
                                                        Mapping {selectedPin?.mapping_target.is_apartment ? 'apartment' : 'plot'}
                                                    </p>
                                                    <strong className="block">{selectedTarget.path}</strong>
                                                    <p className="text-sm font-medium">
                                                        {existing?.points.length === 1
                                                            ? 'Pin saved'
                                                            : existing?.points.length
                                                              ? 'Outline saved'
                                                              : selectedPin?.precision === 'section'
                                                                ? 'Section location only'
                                                                : selectedPin?.precision === 'block'
                                                                  ? 'Block location only'
                                                                  : 'Pin not placed'}
                                                    </p>
                                                    <p className="text-xs">
                                                        {selectedPin?.mapping_target.is_apartment
                                                            ? 'One apartment pin serves all of its niches.'
                                                            : 'This pin is shared by everyone interred in this plot.'}
                                                    </p>
                                                </div>
                                            ) : (
                                                <>
                                                    <p id="map-target-help">Choose the site, a section, or a block to edit its boundary.</p>
                                                    <select
                                                        aria-label="Boundary to edit"
                                                        aria-describedby="map-target-help"
                                                        className="w-full rounded border p-2"
                                                        value={selectedTarget?.id ?? ''}
                                                        onChange={(e) => {
                                                            const nextId = e.target.value;
                                                            if (nextId === (target?.id ?? '') || !canDiscardDraft()) return;
                                                            setTarget(boundaryOptions.find((record) => record.id === nextId) ?? null);
                                                            resetManualDraft();
                                                        }}
                                                    >
                                                        <option value="">Choose a boundary</option>
                                                        {boundaryGroups.map(({ kind, label }) => {
                                                            const options = boundaryOptions.filter((target) => target.kind === kind);
                                                            if (!options.length) return null;
                                                            return (
                                                                <optgroup key={kind} label={label}>
                                                                    {options.map((target) => (
                                                                        <option value={target.id} key={target.id}>
                                                                            {target.path}
                                                                        </option>
                                                                    ))}
                                                                </optgroup>
                                                            );
                                                        })}
                                                    </select>
                                                    {selectedTarget && (
                                                        <div className="wrap-anywhere">
                                                            <p>
                                                                Editing <strong>{selectedTarget.path}</strong>
                                                            </p>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                            {selectedTarget && (
                                                <div
                                                    role="group"
                                                    aria-label="Location actions"
                                                    className="grid grid-cols-2 gap-2 [&>button]:min-h-11 [&>button]:min-w-0 [&>button]:wrap-anywhere"
                                                >
                                                    <button
                                                        type="button"
                                                        className={`bg-blue-700 ${selectedTarget.kind === 'plot' && !selectedPin ? 'col-span-2' : ''}`}
                                                        onClick={() => {
                                                            if (!canDiscardDraft()) return;
                                                            setMode('pin');
                                                            setDraft([]);
                                                            canvas.current?.scrollIntoView({ block: 'nearest' });
                                                        }}
                                                    >
                                                        {selectedTarget.kind === 'plot' ? 'Place pin on map' : 'Place reference point'}
                                                    </button>
                                                    {selectedPin && (
                                                        <button type="button" disabled={!loaded.current} onClick={startCapture}>
                                                            Use current location
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className={selectedTarget.kind === 'plot' ? 'col-span-2' : undefined}
                                                        onClick={() => {
                                                            if (!canDiscardDraft()) return;
                                                            setMode('polygon');
                                                            setDraft([]);
                                                            canvas.current?.scrollIntoView({ block: 'nearest' });
                                                        }}
                                                    >
                                                        {selectedTarget.kind === 'plot' ? 'Draw plot outline' : 'Draw boundary'}
                                                    </button>
                                                </div>
                                            )}
                                            {mode !== 'view' && (
                                                <p className="text-sm">
                                                    {mode === 'pin' ? 'Tap the map to place the pin.' : 'Tap the map to add outline corners.'}
                                                </p>
                                            )}
                                            {hasDraft && (
                                                <div className="grid grid-cols-2 gap-2 [&>button]:min-h-11">
                                                    <button type="button" onClick={() => setDraft((points) => points.slice(0, -1))}>
                                                        Undo point
                                                    </button>
                                                    <button type="button" onClick={resetManualDraft}>
                                                        Discard draft
                                                    </button>
                                                </div>
                                            )}
                                            {!hasDraft && hasSavedLocation && (
                                                <button
                                                    type="button"
                                                    className="min-h-11 w-full"
                                                    onClick={() => {
                                                        setDraft(existing?.points ?? []);
                                                        setMode('view');
                                                    }}
                                                >
                                                    Adjust saved points
                                                </button>
                                            )}
                                            {(hasDraft || hasSavedLocation) && (
                                                <div className="space-y-2 rounded-lg border border-(--map-border) bg-[#f7f9f6] p-3">
                                                    {hasDraft && <p>Drag red points to adjust. The location is not updated until you save.</p>}
                                                    <label className="block">
                                                        Change reason
                                                        <input
                                                            className="min-h-11"
                                                            value={reason}
                                                            onChange={(event) => setReason(event.target.value)}
                                                        />
                                                    </label>
                                                    {hasDraft ? (
                                                        <button
                                                            type="button"
                                                            className="min-h-11 w-full bg-blue-700 disabled:opacity-40"
                                                            disabled={!selectedTarget || !reason.trim()}
                                                            onClick={() => void save()}
                                                        >
                                                            Save location
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="min-h-11 w-full"
                                                            disabled={!reason.trim()}
                                                            onClick={() => {
                                                                if (
                                                                    confirm(
                                                                        `Unlink the map location for ${selectedTarget?.path}? The cemetery record will remain.`,
                                                                    )
                                                                ) {
                                                                    void save(true);
                                                                }
                                                            }}
                                                        >
                                                            Unlink
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </fieldset>
                                    </details>
                                    <WalkingNetworkEditor
                                        network={walkingNetwork}
                                        draft={walkingDraft}
                                        plots={plotsInScope}
                                        canChoosePlot={Boolean(area.blockId)}
                                        plotScopeHint={plotScopeHint}
                                        onRetryPlots={inventory?.failed ? () => setBlockRetry((retry) => retry + 1) : undefined}
                                        notice={walkingNotice}
                                        disabled={captureActive || busy}
                                        onDraftChange={editWalking}
                                        onSave={(candidate, reason) => void saveWalking(candidate, reason)}
                                        onFocusMap={() => canvas.current?.scrollIntoView({ block: 'start' })}
                                    />
                                    <details name="edit-map-tool" className="cemetery-map-section space-y-2">
                                        <summary>Manage reference files</summary>
                                        <BackgroundUpload
                                            endpoint={url('/backgrounds')}
                                            onSuccess={() => {
                                                void reload();
                                                setMessage('Background uploaded as draft. Preview it, then activate it.');
                                            }}
                                            onError={fail}
                                        />
                                        <label className="block">
                                            Manage an uploaded file
                                            <select
                                                value={managedId}
                                                onChange={(e) => {
                                                    setManagedId(e.target.value);
                                                    setBackgroundReason('');
                                                }}
                                            >
                                                <option value="">Choose a file</option>
                                                {data.backgrounds.map((b) => (
                                                    <option key={b.id} value={b.id}>
                                                        {b.name} · {b.active ? 'Active' : 'Draft'}
                                                        {b.local_only ? ' · Local use only' : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                        {selectedBackground && (
                                            <>
                                                <label className="block">
                                                    Background change reason
                                                    <input value={backgroundReason} onChange={(e) => setBackgroundReason(e.target.value)} />
                                                </label>
                                                <button
                                                    className="rounded border p-2"
                                                    disabled={busy || !backgroundReason.trim()}
                                                    onClick={async () => {
                                                        const b = selectedBackground;
                                                        if (!b) return;
                                                        setBusy(true);
                                                        try {
                                                            await axios.patch(url(`/backgrounds/${b.id}`), {
                                                                active: !b.active,
                                                                version: b.version,
                                                                reason: backgroundReason,
                                                            });
                                                            const updated = await reload();
                                                            if (b.format === 'image') {
                                                                if (!b.active) {
                                                                    setBackground(b.id);
                                                                } else {
                                                                    const fallback = updated.backgrounds.find(
                                                                        (item) => item.active && item.format === 'image',
                                                                    );
                                                                    setBackground((current) =>
                                                                        current === b.id ? (fallback?.id ?? 'none') : current,
                                                                    );
                                                                }
                                                            }
                                                            setBackgroundReason('');
                                                        } catch (error) {
                                                            fail(error);
                                                        } finally {
                                                            setBusy(false);
                                                        }
                                                    }}
                                                >
                                                    {selectedBackground.active ? 'Deactivate background' : 'Activate background'}
                                                </button>
                                                {selectedBackground &&
                                                    (selectedBackground.active ? (
                                                        <small>Deactivate this reference before deleting it.</small>
                                                    ) : (
                                                        <button
                                                            className="rounded border border-red-300 p-2 text-red-700"
                                                            disabled={busy || !backgroundReason.trim()}
                                                            onClick={async () => {
                                                                const b = selectedBackground;
                                                                if (
                                                                    !window.confirm(
                                                                        `Permanently delete the uploaded reference "${b.file_name ?? b.name}"? Boundaries drawn in the editor, plot pins, and walkways will stay unchanged. This cannot be undone.`,
                                                                    )
                                                                )
                                                                    return;
                                                                setBusy(true);
                                                                try {
                                                                    await axios.delete(url(`/backgrounds/${b.id}`), {
                                                                        data: { version: b.version, reason: backgroundReason.trim() },
                                                                    });
                                                                    setManagedId('');
                                                                    if (background === b.id) setBackground('none');
                                                                    setReferences((ids) => ids.filter((id) => id !== b.id));
                                                                    await reload();
                                                                    setBackgroundReason('');
                                                                } catch (error) {
                                                                    fail(error);
                                                                } finally {
                                                                    setBusy(false);
                                                                }
                                                            }}
                                                        >
                                                            Delete uploaded reference
                                                        </button>
                                                    ))}
                                            </>
                                        )}
                                    </details>
                                    <section className="cemetery-map-section space-y-2" aria-labelledby="map-public-locator-heading">
                                        <h2 id="map-public-locator-heading">Public locator</h2>
                                        <p>Manage the records and map backgrounds that citizens can see.</p>
                                        <Link
                                            className="cemetery-map-button inline-flex min-h-11 items-center"
                                            href={`/${municipality.slug}/cemetery/admin/sites/${site.id}/locator-review`}
                                        >
                                            Review public locator
                                        </Link>
                                    </section>
                                </>
                            )}
                        </div>
                    </aside>
                    <section ref={mapPanel} tabIndex={-1} className="cemetery-map-panel" aria-label="Cemetery site plan">
                        <header>
                            <strong>{site.name}</strong>
                            <span>
                                {mappedCount} mapped {mappedCount === 1 ? 'location' : 'locations'}
                            </span>
                        </header>
                        {capture && (
                            <section className="cemetery-map-capture" aria-labelledby="cemetery-capture-heading">
                                <h2 id="cemetery-capture-heading" ref={captureHeading} tabIndex={-1}>
                                    Capture location for {capture.target.label}
                                </h2>
                                {capture.target.is_apartment && <p>Saving the apartment location, not a separate pin for the niche.</p>}
                                {capture.status === 'locating' && (
                                    <p role="status">
                                        {capture.bestAccuracy === undefined
                                            ? 'Getting a fresh location reading.'
                                            : `Checking for a better reading. Best accuracy so far: ${Math.ceil(capture.bestAccuracy)} m.`}
                                        {' Stay still beside the plot or apartment.'}
                                    </p>
                                )}
                                {capture.status === 'failed' && <p role="status">{capture.error}</p>}
                                {capture.status === 'ready' && (
                                    <>
                                        <p role="status">
                                            Reported accuracy: {Math.ceil(capture.accuracy)} m. The blue circle shows uncertainty around the phone
                                            reading. Tap the map or drag the red pin to adjust it before saving.
                                        </p>
                                        {captureNeedsReview ? (
                                            <>
                                                <p className="font-semibold text-amber-800">
                                                    This reading may cover nearby plots. Check the pin against a known landmark or retry before saving.
                                                </p>
                                                <label className="flex min-h-11 items-center gap-2 font-semibold">
                                                    <input
                                                        type="checkbox"
                                                        checked={capture.pinConfirmed}
                                                        disabled={busy}
                                                        onChange={(e) => {
                                                            const pinConfirmed = e.target.checked;
                                                            setCapture((previous) => (previous?.status === 'ready' ? { ...previous, pinConfirmed } : previous));
                                                        }}
                                                    />
                                                    I verified the pin marks the correct plot
                                                </label>
                                            </>
                                        ) : (
                                            <p>Retry or cancel if you can’t tell which plot the pin marks.</p>
                                        )}
                                        {capture.replacing && (
                                            <label className="flex min-h-11 items-center gap-2 font-semibold">
                                                <input
                                                    type="checkbox"
                                                    checked={capture.replaceConfirmed}
                                                    disabled={busy}
                                                    onChange={(e) => {
                                                        const replaceConfirmed = e.target.checked;
                                                        setCapture((previous) =>
                                                            previous?.status === 'ready' ? { ...previous, replaceConfirmed } : previous,
                                                        );
                                                    }}
                                                />
                                                Replace the existing plot pin
                                            </label>
                                        )}
                                    </>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    {capture.status !== 'locating' && (
                                        <button className="cemetery-map-button min-h-11" disabled={busy} onClick={() => readCurrentLocation(capture)}>
                                            Retry Location
                                        </button>
                                    )}
                                    <button className="cemetery-map-button min-h-11" disabled={busy} onClick={cancelCapture}>
                                        Cancel Capture
                                    </button>
                                    {capture.status === 'ready' && (
                                        <button
                                            className="cemetery-map-button cemetery-map-capture-save min-h-11"
                                            disabled={busy || !captureCanSave}
                                            onClick={() => void saveCapture()}
                                        >
                                            {busy ? 'Saving location...' : 'Save Plot Location'}
                                        </button>
                                    )}
                                </div>
                            </section>
                        )}
                        <div className="cemetery-map-canvas relative isolate">
                            <div ref={canvas} className="absolute inset-0 z-0" aria-label="Cemetery map" />
                            <MapCompass compactOnMobile />
                        </div>
                        <footer className="cemetery-map-legend">
                            {Object.entries({
                                Site: color.site,
                                Section: color.section,
                                Block: color.block,
                                Plot: color.plot,
                                ...(showWalkways ? { Walkway: '#0f766e' } : {}),
                                ...(route ? { 'Walking route': routeColor } : {}),
                                'Selected / draft': '#dc2626',
                            }).map(([label, tone]) => (
                                <span key={label}>
                                    <i aria-hidden="true" style={{ backgroundColor: tone }} />
                                    {label}
                                </span>
                            ))}
                            <span className="cemetery-map-coordinates">
                                {cursor ? `${cursor.lat.toFixed(6)}, ${cursor.lng.toFixed(6)}` : 'Latitude / longitude (WGS84)'}
                            </span>
                        </footer>
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}

function BackgroundUpload({ endpoint, onSuccess, onError }: { endpoint: string; onSuccess: () => void; onError: (error: unknown) => void }) {
    const [busy, setBusy] = useState(false);
    const [kind, setKind] = useState('image');
    return (
        <details className="border-t pt-3">
            <summary>Add reference file</summary>
            <form
                className="space-y-2 pt-2"
                onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const data = new FormData(form);
                    setBusy(true);
                    try {
                        const file = data.get('reference') as File;
                        data.delete('reference');
                        if (kind === 'geojson') {
                            const features = JSON.parse(await file.text());
                            await axios.post(endpoint, {
                                name: data.get('name'),
                                category: data.get('category'),
                                format: 'geojson',
                                features,
                                attribution: data.get('attribution'),
                                local_only: data.get('local_only') === '1',
                                rights_confirmed: true,
                            });
                        } else {
                            data.append('image', file);
                            data.append('format', 'image');
                            await axios.post(endpoint, data);
                        }
                        form.reset();
                        onSuccess();
                    } catch (error) {
                        onError(error);
                    } finally {
                        setBusy(false);
                    }
                }}
            >
                <label>
                    What are you adding?
                    <select value={kind} onChange={(e) => setKind(e.target.value)}>
                        <option value="image">Background image</option>
                        <option value="geojson">Boundary guide</option>
                    </select>
                </label>
                <input name="name" placeholder="Reference name" aria-label="Reference name" required className="w-full rounded border p-2" />
                <select name="category" aria-label="Category" className="w-full rounded border p-2">
                    <option value="clean">Clean reference</option>
                    <option value="satellite">Satellite reference</option>
                </select>
                <input type="file" name="reference" key={kind} accept={kind === 'image' ? '.png,.webp' : '.geojson'} required className="w-full" />
                <p className="text-sm">
                    {kind === 'image'
                        ? 'Enter the WGS84 edge bounds from the image export, not pixel coordinates.'
                        : 'This guide does not replace the saved site boundary.'}
                </p>
                {kind === 'image' &&
                    ['West longitude', 'South latitude', 'East longitude', 'North latitude'].map((label, i) => (
                        <input
                            key={label}
                            aria-label={label}
                            placeholder={label}
                            required
                            name={`bounds[${i}]`}
                            type="number"
                            step="any"
                            className="w-full rounded border p-2"
                        />
                    ))}
                <input
                    name="attribution"
                    placeholder="Source / attribution"
                    aria-label="Source attribution"
                    required
                    className="w-full rounded border p-2"
                />
                <select name="local_only" aria-label="Usage restriction" className="w-full rounded border p-2">
                    <option value="1">Local testing only</option>
                    <option value="0">Approved for deployment</option>
                </select>
                <label className="block text-sm">
                    <input type="checkbox" name="rights_confirmed" value="1" required /> I have permission to use this reference for the selected
                    purpose.
                </label>
                <button disabled={busy} className="rounded border p-2">
                    Upload draft
                </button>
            </form>
        </details>
    );
}
