import assert from 'node:assert/strict';
import { findWalkingRoute, finishWalkway, sketchHit } from '../../resources/js/pages/Cemetery/Admin/Maps/walking-network.ts';

const gate = { id: 'gate', kind: 'gate', label: 'Main Gate', point: [121.85, 13.318] };
const junction = { id: 'junction', kind: 'junction', label: 'Section A', point: [121.8502, 13.318] };
const access = { id: 'access', kind: 'landmark', label: 'Apartment entrance', point: [121.8504, 13.318] };
const corner = [121.8501, 13.31805];
const network = {
    version: 1,
    markers: [gate, junction, access],
    walkways: [
        { id: 'a', start_id: junction.id, end_id: gate.id, points: [corner] },
        { id: 'b', start_id: junction.id, end_id: access.id, points: [] },
        { id: 'long-detour', start_id: gate.id, end_id: access.id, points: [[121.85, 13.321]] },
    ],
    plot_access: [{ plot_id: 'apartment', marker_id: access.id }],
};

assert.deepEqual(findWalkingRoute(network, 'apartment'), { gate, access, points: [gate.point, corner, junction.point, access.point] });
assert.equal(findWalkingRoute(network, 'missing-plot'), null);
assert.equal(findWalkingRoute({ ...network, markers: [junction, access] }, 'apartment'), null);
assert.equal(findWalkingRoute({ ...network, walkways: [network.walkways[0]] }, 'apartment'), null);
assert.deepEqual(findWalkingRoute({ ...network, plot_access: [{ plot_id: 'next-to-gate', marker_id: gate.id }] }, 'next-to-gate')?.points, [
    gate.point,
]);
const base = { version: 2, markers: [{ ...gate, point: [0, 0] }], walkways: [], plot_access: [] };
const loop = finishWalkway(base, [
    { point: [0, 0], markerId: gate.id },
    { point: [100, 0] },
    { point: [100, 100] },
    { point: [0, 0], reuseIndex: 0 },
]);
assert.equal(loop.walkways.length, 3);

// Enter at Gate, circle back to A (not the first dot), and continue out to the lot.
const project = ([x, y]) => ({ x: x * 100, y: y * 100 });
const entrance = [{ point: [0, 0], markerId: gate.id }, { point: [1, 0] }, { point: [2, 0] }, { point: [2, 1] }];
const reuse = sketchHit([1.04, 0.02], base, entrance, project);
assert.deepEqual(reuse, { point: [1, 0], reuseIndex: 1 });
const unclosed = finishWalkway(base, entrance);
assert.ok(!unclosed.markers.some((m) => m.point[0] === 1)); // undo leaves A a bend
const reopened = JSON.parse(JSON.stringify(finishWalkway(base, [...entrance, reuse, { point: [1, -1] }])));
const at = (point) => reopened.markers.filter((m) => String(m.point) === String(point));
assert.equal(at([1, 0]).length, 1);
assert.equal(reopened.walkways.filter((e) => e.start_id === at([1, 0])[0].id || e.end_id === at([1, 0])[0].id).length, 4);
for (const dest of [
    [2, 1],
    [1, -1],
]) {
    const route = findWalkingRoute({ ...reopened, plot_access: [{ plot_id: 'lot', marker_id: at(dest)[0].id }] }, 'lot');
    assert.deepEqual(route.points.at(-1), dest);
}
const hit = sketchHit([50, 2], loop, [], ([x, y]) => ({ x, y }));
assert.deepEqual(hit.point, [50, 0]);
const branch = finishWalkway(loop, [hit, { point: [50, -40] }]);
assert.equal(branch.walkways.length, 5);
const end = branch.markers.find((m) => m.point[1] === -40);
assert.deepEqual(findWalkingRoute({ ...branch, plot_access: [{ plot_id: 'lot', marker_id: end.id }] }, 'lot').points, [
    [0, 0],
    [50, 0],
    [50, -40],
]);
assert.equal(loop.walkways.length, 3);
const crossing = finishWalkway(loop, [{ point: [50, -40] }, { point: [50, 0] }, { point: [50, 40] }]);
assert.equal(findWalkingRoute({ ...crossing, plot_access: [{ plot_id: 'lot', marker_id: crossing.markers.at(-1).id }] }, 'lot'), null);

console.log('PASS: shortest route, reverse traversal, loops, explicit junction splits, and disconnected crossings.');
