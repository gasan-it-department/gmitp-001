export type MapPoint = [number, number];
export type MarkerKind = 'gate' | 'landmark' | 'junction';
export type WalkingMarker = { id: string; kind: MarkerKind; label: string; note?: string | null; point: MapPoint };
type WalkwayGeometry = { start_id: string; end_id: string; points: MapPoint[] };
export type Walkway = WalkwayGeometry & { id: string };
export type WalkingGraph = { markers: WalkingMarker[]; walkways: WalkwayGeometry[] };
export type WalkingNetwork = {
    version: number;
    markers: WalkingMarker[];
    walkways: Walkway[];
    plot_access: { plot_id: string; marker_id: string }[];
};
export type SketchVertex = { point: MapPoint; markerId?: string; split?: { walkwayId: string; offset: number }; reuseIndex?: number };
export type WalkingDraft =
    | {
          kind: 'sketch';
          vertices: SketchVertex[];
          pending?: SketchVertex;
          raw?: MapPoint;
          checked: boolean;
          candidate?: WalkingNetwork;
          error?: string;
          version: number;
      }
    | { kind: 'marker'; id?: string; markerKind: MarkerKind; label: string; note: string; point: MapPoint | null }
    | { kind: 'walkway'; id?: string; startId: string; endId: string; points: MapPoint[]; checked: boolean }
    | { kind: 'access'; plotId: string; markerId: string };

export const emptyWalkingNetwork: WalkingNetwork = { version: 0, markers: [], walkways: [], plot_access: [] };

export function walkwayPoints(walkway: WalkwayGeometry, markers: Map<string, WalkingMarker>): MapPoint[] {
    const start = markers.get(walkway.start_id);
    const end = markers.get(walkway.end_id);
    return start && end ? [start.point, ...walkway.points, end.point] : [];
}

function lineLength(points: MapPoint[]): number {
    const radians = Math.PI / 180;
    let length = 0;
    for (let i = 1; i < points.length; i++) {
        const [lng, lat] = points[i];
        const [lastLng, lastLat] = points[i - 1];
        const a =
            Math.sin(((lat - lastLat) * radians) / 2) ** 2 +
            Math.cos(lat * radians) * Math.cos(lastLat * radians) * Math.sin(((lng - lastLng) * radians) / 2) ** 2;
        length += 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)));
    }
    return length;
}

export function findWalkingRoute(network: WalkingNetwork, plotId: string) {
    const accessId = network.plot_access.find((link) => link.plot_id === plotId)?.marker_id;
    return accessId ? findWalkingRouteToMarker(network, accessId) : null;
}

export function findWalkingRouteToMarker(network: WalkingGraph, accessId: string) {
    const markers = new Map(network.markers.map((marker) => [marker.id, marker]));
    const gate = network.markers.find((marker) => marker.kind === 'gate');
    const access = markers.get(accessId);
    if (!gate || !access) return null;

    // Only explicit shared endpoints make a junction, not lines that cross visually.
    type Edge = { to: string; points: MapPoint[]; length: number };
    const adjacency = new Map<string, Edge[]>(network.markers.map((marker) => [marker.id, []]));
    for (const walkway of network.walkways) {
        const points = walkwayPoints(walkway, markers);
        if (!points.length) continue;
        const length = lineLength(points);
        adjacency.get(walkway.start_id)?.push({ to: walkway.end_id, points, length });
        adjacency.get(walkway.end_id)?.push({ to: walkway.start_id, points: [...points].reverse(), length });
    }

    const pending = new Set(adjacency.keys());
    const distances = new Map<string, number>([[gate.id, 0]]);
    const previous = new Map<string, { from: string; points: MapPoint[] }>();
    while (pending.size) {
        let current: string | undefined;
        let shortest = Infinity;
        for (const id of pending) {
            const distance = distances.get(id) ?? Infinity;
            if (distance < shortest) {
                current = id;
                shortest = distance;
            }
        }
        if (!current || current === access.id) break;
        pending.delete(current);
        for (const edge of adjacency.get(current) ?? []) {
            const next = shortest + edge.length;
            if (pending.has(edge.to) && next < (distances.get(edge.to) ?? Infinity)) {
                distances.set(edge.to, next);
                previous.set(edge.to, { from: current, points: edge.points });
            }
        }
    }
    if (!distances.has(access.id)) return null;

    const segments: MapPoint[][] = [];
    let current = access.id;
    while (current !== gate.id) {
        const edge = previous.get(current);
        if (!edge) return null;
        segments.push(edge.points.slice(1));
        current = edge.from;
    }
    return { gate, access, points: [gate.point, ...segments.reverse().flat()] };
}

const same = (a: MapPoint, b: MapPoint) => a[0] === b[0] && a[1] === b[1];

// Build a complete candidate without changing saved data. Ordinary corners stay geometry.
export function finishWalkway(network: WalkingNetwork, vertices: SketchVertex[]): WalkingNetwork {
    if (vertices.length < 2) throw new Error('Tap at least two points.');
    const markers = [...network.markers];
    const edges = [...network.walkways];
    const indexes = new Map<number, string>();
    const splits = new Map<string, { offset: number; id: string; point: MapPoint }[]>();
    let number = 1;
    const junction = (point: MapPoint) => {
        while (markers.some((m) => m.label === 'Junction ' + number)) number++;
        const marker: WalkingMarker = { id: crypto.randomUUID(), kind: 'junction', label: 'Junction ' + number++, point };
        markers.push(marker);
        return marker.id;
    };
    // Promote only referenced bends; undoing a reuse removes the reference before this runs.
    const shared = new Set(vertices.map((v) => v.reuseIndex).filter((index) => index !== undefined));
    for (const [i, vertex] of vertices.entries()) {
        if (i && same(vertex.point, vertices[i - 1].point)) throw new Error('Remove the repeated point using Undo.');
        if (vertex.reuseIndex !== undefined) {
            const earlier = indexes.get(vertex.reuseIndex);
            if (!earlier || !same(vertex.point, vertices[vertex.reuseIndex].point)) throw new Error('Invalid junction. Undo the last point.');
            indexes.set(i, earlier);
        } else if (vertex.markerId) indexes.set(i, vertex.markerId);
        else if (vertex.split) {
            const { walkwayId, offset } = vertex.split;
            const list = splits.get(walkwayId) ?? [];
            const previous = list.find((item) => Math.abs(item.offset - offset) < 1e-8);
            const id = previous?.id ?? junction(vertex.point);
            if (!previous) list.push({ offset, id, point: vertex.point });
            splits.set(walkwayId, list);
            indexes.set(i, id);
        } else if (!i || i === vertices.length - 1 || shared.has(i)) indexes.set(i, junction(vertex.point));
    }
    const markerMap = new Map(markers.map((m) => [m.id, m]));
    for (const [edgeId, cuts] of splits) {
        const index = edges.findIndex((e) => e.id === edgeId);
        if (index < 0) throw new Error('Walkway changed. Cancel and start again.');
        const [edge] = edges.splice(index, 1);
        const path = walkwayPoints(edge, markerMap);
        const stops = [{ offset: 0, id: edge.start_id }, ...cuts.sort((a, b) => a.offset - b.offset), { offset: path.length - 1, id: edge.end_id }];
        for (let i = 1; i < stops.length; i++) {
            const a = stops[i - 1],
                b = stops[i];
            edges.push({
                id: i === 1 ? edge.id : crypto.randomUUID(),
                start_id: a.id,
                end_id: b.id,
                points: path.slice(Math.floor(a.offset) + 1, Math.ceil(b.offset)),
            });
        }
    }
    const add = (start: string, end: string, points: MapPoint[]) => {
        if (start === end || edges.some((e) => (e.start_id === start && e.end_id === end) || (e.start_id === end && e.end_id === start)))
            throw new Error('These endpoints are already connected. Add a bend on the alternate path, or edit the saved walkway.');
        edges.push({ id: crypto.randomUUID(), start_id: start, end_id: end, points });
    };
    let first = 0;
    for (let i = 1; i < vertices.length; i++) {
        if (!indexes.has(i)) continue;
        const a = indexes.get(first)!,
            b = indexes.get(i)!;
        const bends = vertices.slice(first + 1, i).map((v) => v.point);
        if (a === b) {
            if (bends.length < 2 || same(bends[0], bends[bends.length - 1]))
                throw new Error('Add at least two different bends before closing the loop.');
            const x = junction(bends[0]),
                y = junction(bends[bends.length - 1]);
            add(a, x, []);
            add(x, y, bends.slice(1, -1));
            add(y, b, []);
        } else if (bends.length && edges.some((e) => [e.start_id, e.end_id].includes(a) && [e.start_id, e.end_id].includes(b))) {
            const x = junction(bends[0]);
            add(a, x, []);
            add(x, b, bends.slice(1));
        } else if (!bends.length && edges.some((e) => e.points.length && [e.start_id, e.end_id].includes(a) && [e.start_id, e.end_id].includes(b))) {
            const from = vertices[first].point,
                to = vertices[i].point;
            const mid = junction([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
            add(a, mid, []);
            add(mid, b, []);
        } else add(a, b, bends);
        first = i;
    }
    return { ...network, markers, walkways: edges };
}

type ProjectPoint = (point: MapPoint) => { x: number; y: number };

export function nearbySketchVertex(point: MapPoint, vertices: SketchVertex[], project: ProjectPoint): number | undefined {
    const cursor = project(point);
    let nearest: number | undefined;
    let radius = 10;
    const last = vertices.at(-1);
    for (let i = 0; i < vertices.length - 1; i++) {
        const vertex = vertices[i];
        if (vertex.reuseIndex !== undefined || (last && same(last.point, vertex.point))) continue;
        const screen = project(vertex.point);
        const distance = Math.hypot(cursor.x - screen.x, cursor.y - screen.y);
        if (distance <= radius) {
            radius = distance;
            nearest = i;
        }
    }
    return nearest;
}

export function sketchHit(
    point: MapPoint,
    network: WalkingNetwork,
    vertices: SketchVertex[],
    project: (point: MapPoint) => { x: number; y: number },
): SketchVertex {
    const p = project(point);
    const distance = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y);
    const index = nearbySketchVertex(point, vertices, project);
    if (index !== undefined) return { point: vertices[index].point, reuseIndex: index };
    let best = 10;
    let hit: SketchVertex = { point };
    for (const m of network.markers) {
        const d = distance(project(m.point));
        if (d <= best) {
            best = d;
            hit = { point: m.point, markerId: m.id };
        }
    }
    if (hit.markerId) return hit;
    const markers = new Map(network.markers.map((m) => [m.id, m]));
    for (const edge of network.walkways) {
        const path = walkwayPoints(edge, markers);
        for (let i = 1; i < path.length; i++) {
            const a = project(path[i - 1]),
                b = project(path[i]),
                dx = b.x - a.x,
                dy = b.y - a.y;
            const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
            const d = distance({ x: a.x + t * dx, y: a.y + t * dy });
            if (d <= best) {
                best = d;
                hit = {
                    point: [path[i - 1][0] + t * (path[i][0] - path[i - 1][0]), path[i - 1][1] + t * (path[i][1] - path[i - 1][1])],
                    split: { walkwayId: edge.id, offset: i - 1 + t },
                };
            }
        }
    }
    return hit;
}
