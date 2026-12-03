import L from 'leaflet';
import type { MapPoint } from '../Admin/Maps/walking-network';

type PlotPin = { point: MapPoint; label: string };

export type CemeteryOverview = {
    id: string;
    name: string;
    boundary: MapPoint[];
    sections: { label: string; points: MapPoint[] }[];
    pins: PlotPin[];
};

export const plotPinColor = '#426961';
export const latLng = ([longitude, latitude]: MapPoint): L.LatLngTuple => [latitude, longitude];

function labelText(label: string) {
    const content = document.createElement('span');
    content.textContent = label;
    return content;
}

export function addCemeteryOutlines(map: L.Map, overview: CemeteryOverview, muted: boolean) {
    if (overview.boundary.length >= 3) {
        L.polygon(overview.boundary.map(latLng), {
            className: 'public-locator-boundary',
            color: '#305e54',
            weight: 2,
            opacity: muted ? 0.5 : 0.9,
            fill: false,
            interactive: false,
        }).addTo(map);
    }
    for (const { label, points } of overview.sections) {
        if (!points.length) continue;
        const style = {
            className: 'public-locator-section',
            color: '#547d9a',
            weight: 2,
            opacity: muted ? 0.45 : 0.8,
            fillOpacity: muted ? 0.03 : 0.07,
        };
        const area = points.length === 1 ? L.circleMarker(latLng(points[0]), { ...style, radius: 7 }) : L.polygon(points.map(latLng), style);
        area.bindPopup(labelText(label)).addTo(map);
    }
}

export function addPlotPins(map: L.Map, pins: PlotPin[], destination: L.LatLng | null, muted: boolean) {
    if (!pins.length) return;
    const pane = 'locatorPlotPins';
    map.createPane(pane).style.zIndex = '430';
    const layer = L.layerGroup().addTo(map);
    const places = pins
        .map(({ point, label }) => ({ position: L.latLng(latLng(point)), label }))
        .filter(({ position }) => !destination?.equals(position));
    let lastZoom: number | undefined;
    let groups: { position: L.LatLng; labels: string[] }[] = [];
    const visibleMarkers = new Map<number, L.Marker>();

    const refresh = () => {
        const zoom = map.getZoom();
        if (zoom !== lastZoom) {
            lastZoom = zoom;
            layer.clearLayers();
            visibleMarkers.clear();

            // Group in screen-size cells that stay in place as the map pans.
            const cellSize = zoom >= 21 ? 18 : 34;
            const grouped = new Map<string, typeof places>();
            for (const place of places) {
                const { x, y } = map.project(place.position, zoom);
                const cell = `${Math.floor(x / cellSize)}:${Math.floor(y / cellSize)}`;
                const group = grouped.get(cell);
                if (group) group.push(place);
                else grouped.set(cell, [place]);
            }
            groups = [...grouped.values()].map((group) => ({
                position: L.latLngBounds(group.map(({ position }) => position)).getCenter(),
                labels: group.map(({ label }) => label),
            }));
        }
        const view = map.getBounds().pad(0.25);
        groups.forEach(({ position, labels }, index) => {
            const existing = visibleMarkers.get(index);
            if (!view.contains(position)) {
                if (existing) {
                    layer.removeLayer(existing);
                    visibleMarkers.delete(index);
                }
                return;
            }
            if (existing) return;

            const count = labels.length;
            const clustered = count > 1;
            const canZoom = clustered && zoom < map.getMaxZoom();
            const title = clustered ? `${count} mapped plots. ${canZoom ? 'Zoom in' : 'View plot labels'}` : labels[0];
            const marker = L.marker(position, {
                pane,
                title,
                opacity: muted ? 0.65 : 1,
                icon: L.divIcon({
                    className: clustered ? 'public-locator-plot-cluster' : 'public-locator-plot',
                    iconSize: clustered ? [28, 28] : [22, 22],
                    html: clustered
                        ? `<span class="grid size-full place-items-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-sm" style="background:${plotPinColor}">${count}</span>`
                        : `<span class="grid size-full place-items-center"><span class="size-2.5 rounded-full border border-white shadow-sm" style="background:${plotPinColor}"></span></span>`,
                }),
            });
            if (canZoom) {
                marker.on('click', () => map.setView(position, Math.min(zoom + 2, map.getMaxZoom())));
            } else if (clustered) {
                const list = document.createElement('ul');
                for (const label of labels) {
                    const item = document.createElement('li');
                    item.textContent = label;
                    list.append(item);
                }
                marker.bindPopup(list, { maxHeight: 180 });
            } else {
                marker.bindPopup(labelText(title));
            }
            layer.addLayer(marker);
            marker.getElement()?.setAttribute('aria-label', title);
            visibleMarkers.set(index, marker);
        });
    };

    map.on('moveend', refresh);
    map.once('unload', () => map.off('moveend', refresh));
    refresh();
}
