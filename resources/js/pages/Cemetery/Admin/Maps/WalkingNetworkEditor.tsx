import { useCallback, useEffect } from 'react';
import type { MarkerKind, SketchVertex, WalkingDraft, WalkingNetwork } from './walking-network';
import { finishWalkway } from './walking-network';

const markerLabels: Record<MarkerKind, string> = { gate: 'Main Gate', landmark: 'Landmark', junction: 'Junction / access point' };

export function WalkingNetworkEditor({
    network,
    draft,
    plots,
    canChoosePlot,
    plotScopeHint,
    onRetryPlots,
    notice,
    disabled,
    onDraftChange,
    onSave,
    onFocusMap,
}: {
    network: WalkingNetwork | null;
    draft: WalkingDraft | null;
    plots: { id: string; path: string }[];
    canChoosePlot: boolean;
    plotScopeHint: string;
    onRetryPlots?: () => void;
    notice: string;
    disabled: boolean;
    onDraftChange: (draft: WalkingDraft | null) => void;
    onSave: (candidate: WalkingNetwork, reason: string) => void;
    onFocusMap: () => void;
}) {
    const lastPoint = draft?.kind === 'sketch' ? draft.vertices.at(-1) : undefined;
    const canUndo = !disabled && draft?.kind === 'sketch' && !draft.candidate && Boolean(draft.pending || draft.vertices.length);
    const undoPoint = useCallback(() => {
        if (!canUndo || draft?.kind !== 'sketch') return;
        onDraftChange({
            ...draft,
            vertices: draft.pending ? draft.vertices : draft.vertices.slice(0, -1),
            pending: undefined,
            raw: undefined,
            error: undefined,
        });
    }, [canUndo, draft, onDraftChange]);

    const commitPoint = (point: SketchVertex) => {
        if (draft?.kind !== 'sketch') return;
        onDraftChange({ ...draft, vertices: [...draft.vertices, point], pending: undefined, raw: undefined });
    };

    useEffect(() => {
        if (!canUndo) return;
        const handleKey = (event: KeyboardEvent) => {
            if (
                event.defaultPrevented ||
                event.isComposing ||
                event.shiftKey ||
                event.altKey ||
                !(event.ctrlKey || event.metaKey) ||
                event.key.toLowerCase() !== 'z'
            )
                return;
            const target = event.target;
            if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;
            event.preventDefault();
            if (!event.repeat) undoPoint();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [canUndo, undoPoint]);

    const markers = network?.markers ?? [];
    const markerLabel = (id: string) => markers.find((marker) => marker.id === id)?.label ?? 'Missing marker';
    const markerInUse =
        draft?.kind === 'marker' &&
        (network?.walkways.some((walkway) => walkway.start_id === draft.id || walkway.end_id === draft.id) ||
            network?.plot_access.some((link) => link.marker_id === draft.id));
    const markerOptions = markers.map((marker) => (
        <option key={marker.id} value={marker.id}>
            {marker.label} ({markerLabels[marker.kind]})
        </option>
    ));
    const changeMarker = (id: string) => {
        const marker = markers.find((candidate) => candidate.id === id);
        if (marker) onDraftChange({ kind: 'marker', id, markerKind: marker.kind, label: marker.label, note: marker.note ?? '', point: marker.point });
    };
    const changeWalkway = (id: string) => {
        const walkway = network?.walkways.find((candidate) => candidate.id === id);
        if (walkway)
            onDraftChange({
                kind: 'walkway',
                id,
                startId: walkway.start_id,
                endId: walkway.end_id,
                points: walkway.points,
                checked: false,
            });
    };

    return (
        <details name="edit-map-tool" className="cemetery-map-section space-y-2">
            <summary>Edit gates and walkways</summary>
            <p>
                Draw the walkways, connect branches at junctions, then link each plot to a reachable access point. Use Main Gate as the start for
                visitor routes.
            </p>
            {draft && <p>Saved markers and walkways are shown while editing. Draft geometry is orange.</p>}
            {notice && <p role="status">{notice}</p>}
            {network && (
                <fieldset className="min-w-0 space-y-2" disabled={disabled}>
                    {!draft && (
                        <>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className="min-h-11"
                                    onClick={() => onDraftChange({ kind: 'marker', markerKind: 'gate', label: 'Main Gate', note: '', point: null })}
                                    disabled={markers.some((marker) => marker.kind === 'gate')}
                                >
                                    Place Main Gate
                                </button>
                                <button
                                    className="min-h-11"
                                    onClick={() => onDraftChange({ kind: 'marker', markerKind: 'junction', label: '', note: '', point: null })}
                                >
                                    Add marker
                                </button>
                                <button
                                    className="min-h-11"
                                    onClick={() => onDraftChange({ kind: 'sketch', vertices: [], checked: false, version: network.version })}
                                >
                                    Draw walkway
                                </button>
                                <button
                                    className="min-h-11"
                                    disabled={!markers.length || !canChoosePlot}
                                    onClick={() => onDraftChange({ kind: 'access', plotId: '', markerId: '' })}
                                >
                                    Link plot access
                                </button>
                            </div>
                            {!plots.length && plotScopeHint && <p>{plotScopeHint}</p>}
                            {!!markers.length && (
                                <label className="block">
                                    Edit saved marker
                                    <select value="" onChange={(event) => changeMarker(event.target.value)}>
                                        <option value="">Choose a marker</option>
                                        {markerOptions}
                                    </select>
                                </label>
                            )}
                            {!!network.walkways.length && (
                                <label className="block">
                                    Edit saved walkway
                                    <select value="" onChange={(event) => changeWalkway(event.target.value)}>
                                        <option value="">Choose a walkway</option>
                                        {network.walkways.map((walkway) => (
                                            <option key={walkway.id} value={walkway.id}>
                                                {markerLabel(walkway.start_id)} to {markerLabel(walkway.end_id)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                        </>
                    )}
                    {draft?.kind === 'marker' && (
                        <>
                            <label className="block">
                                Marker type
                                <select
                                    value={draft.markerKind}
                                    onChange={(event) => {
                                        const markerKind = event.target.value as MarkerKind;
                                        onDraftChange({ ...draft, markerKind, label: draft.label || (markerKind === 'gate' ? 'Main Gate' : '') });
                                    }}
                                >
                                    {Object.entries(markerLabels).map(([value, label]) => (
                                        <option
                                            key={value}
                                            value={value}
                                            disabled={value === 'gate' && markers.some((marker) => marker.kind === 'gate' && marker.id !== draft.id)}
                                        >
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="block">
                                Marker name
                                <input
                                    maxLength={100}
                                    value={draft.label}
                                    onChange={(event) => onDraftChange({ ...draft, label: event.target.value })}
                                />
                            </label>
                            <label className="block">
                                Marker note (optional)
                                <input
                                    maxLength={500}
                                    value={draft.note}
                                    onChange={(event) => onDraftChange({ ...draft, note: event.target.value })}
                                />
                            </label>
                            <p>{draft.point ? 'Position selected. Tap the map again to adjust it.' : 'Tap the map to place this marker.'}</p>
                            {draft.id && <p>Moving a marker also moves the endpoint of any walkway connected to it.</p>}
                            {markerInUse && <p>Remove the connected walkways and plot access links before deleting this marker.</p>}
                            <div className="flex flex-wrap gap-2">
                                <button onClick={onFocusMap}>Go to map</button>
                                <button
                                    className="bg-blue-700"
                                    disabled={!draft.label.trim() || !draft.point}
                                    onClick={() => {
                                        if (!draft.point || !draft.label.trim()) return;
                                        const marker = {
                                            id: draft.id ?? crypto.randomUUID(),
                                            kind: draft.markerKind,
                                            label: draft.label.trim(),
                                            note: draft.note.trim() || null,
                                            point: draft.point,
                                        };
                                        onSave(
                                            { ...network, markers: [...markers.filter((item) => item.id !== marker.id), marker] },
                                            `Saved walking marker: ${marker.label}`,
                                        );
                                    }}
                                >
                                    Save marker
                                </button>
                                {draft.id && (
                                    <button
                                        disabled={markerInUse}
                                        onClick={() => {
                                            if (confirm(`Remove walking marker ${draft.label}?`))
                                                onSave(
                                                    { ...network, markers: markers.filter((marker) => marker.id !== draft.id) },
                                                    `Removed walking marker: ${draft.label}`,
                                                );
                                        }}
                                    >
                                        Remove marker
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                    {draft?.kind === 'sketch' && (
                        <>
                            <p>
                                {draft.candidate
                                    ? 'Review the orange walkway before saving.'
                                    : draft.vertices.length === 0
                                      ? 'Tap the map to add at least two points.'
                                      : 'Tap an earlier dot to close a loop. To add a separate branch, save this walkway and start a new one from the saved path.'}
                            </p>
                            <p>
                                {draft.vertices.length} {draft.vertices.length === 1 ? 'point' : 'points'}
                                {lastPoint?.markerId ? ' · Connected to ' + markerLabel(lastPoint.markerId) : ''}
                            </p>
                            {lastPoint?.reuseIndex !== undefined && <p role="status">Connected to existing point {lastPoint.reuseIndex + 1}.</p>}
                            {draft.error && <p role="alert">{draft.error}</p>}
                            {draft.pending && (
                                <div>
                                    <p>This point touches a saved walkway. Connect the paths at this point?</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" className="min-h-11" onClick={() => commitPoint(draft.pending!)}>
                                            Connect here
                                        </button>
                                        <button type="button" className="min-h-11" onClick={() => commitPoint({ point: draft.raw! })}>
                                            Keep separate
                                        </button>
                                    </div>
                                </div>
                            )}
                            <div role="group" aria-label="Walkway drawing controls" className="grid grid-cols-2 gap-2">
                                <button type="button" className="min-h-11" onClick={onFocusMap}>
                                    Go to map
                                </button>
                                {!draft.candidate && (
                                    <>
                                        <button
                                            type="button"
                                            className="min-h-11"
                                            disabled={!canUndo}
                                            onClick={undoPoint}
                                            aria-keyshortcuts="Control+Z Meta+Z"
                                            title="Undo last point (Ctrl+Z or Command+Z)"
                                        >
                                            Undo point
                                        </button>
                                        <button
                                            type="button"
                                            className="col-span-2 min-h-11 bg-blue-700"
                                            disabled={!!draft.pending || draft.vertices.length < 2}
                                            onClick={() => {
                                                try {
                                                    if (draft.version !== network.version)
                                                        throw new Error('Walking map changed. Cancel and draw again.');
                                                    onDraftChange({
                                                        ...draft,
                                                        candidate: finishWalkway(network, draft.vertices),
                                                        checked: false,
                                                        error: undefined,
                                                    });
                                                } catch (error) {
                                                    onDraftChange({
                                                        ...draft,
                                                        error: error instanceof Error ? error.message : 'Unable to finish walkway.',
                                                    });
                                                }
                                            }}
                                        >
                                            Finish walkway
                                        </button>
                                    </>
                                )}
                                {draft.candidate && (
                                    <button
                                        type="button"
                                        className="min-h-11"
                                        onClick={() => onDraftChange({ ...draft, candidate: undefined, checked: false })}
                                    >
                                        Continue drawing
                                    </button>
                                )}
                            </div>
                            {draft.candidate && (
                                <>
                                    <label className="flex min-h-11 items-center gap-2">
                                        <input
                                            type="checkbox"
                                            className="size-4 shrink-0"
                                            checked={draft.checked}
                                            onChange={(e) => onDraftChange({ ...draft, checked: e.target.checked })}
                                        />{' '}
                                        I checked that this walkway is open and walkable.
                                    </label>
                                    <button
                                        type="button"
                                        className="min-h-11 w-full bg-blue-700"
                                        disabled={!draft.checked}
                                        onClick={() => onSave(draft.candidate!, 'Saved drawn walkway')}
                                    >
                                        Save walkway
                                    </button>
                                </>
                            )}
                        </>
                    )}
                    {draft?.kind === 'walkway' && (
                        <>
                            <label className="block">
                                Start marker
                                <select
                                    name="walking_start"
                                    value={draft.startId}
                                    onChange={(event) => onDraftChange({ ...draft, startId: event.target.value, checked: false })}
                                >
                                    <option value="">Choose start</option>
                                    {markerOptions}
                                </select>
                            </label>
                            <label className="block">
                                End marker
                                <select
                                    name="walking_end"
                                    value={draft.endId}
                                    onChange={(event) => onDraftChange({ ...draft, endId: event.target.value, checked: false })}
                                >
                                    <option value="">Choose end</option>
                                    {markerOptions}
                                </select>
                            </label>
                            <p>
                                Drag an orange bend to move it. Tap the map to append a bend before the end marker. To move a shared endpoint, use
                                Edit saved marker. Changes apply only after Save walkway.
                            </p>
                            <p>{draft.points.length} corners added</p>
                            <div className="flex flex-wrap gap-2">
                                <button onClick={onFocusMap}>Go to map</button>
                                <button
                                    disabled={!draft.points.length}
                                    onClick={() => onDraftChange({ ...draft, points: draft.points.slice(0, -1), checked: false })}
                                >
                                    Undo corner
                                </button>
                                <button disabled={!draft.points.length} onClick={() => onDraftChange({ ...draft, points: [], checked: false })}>
                                    Clear corners
                                </button>
                            </div>
                            <label className="flex items-start gap-2">
                                <input
                                    type="checkbox"
                                    checked={draft.checked}
                                    onChange={(event) => onDraftChange({ ...draft, checked: event.target.checked })}
                                />
                                I checked that this walkway is open and walkable.
                            </label>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className="bg-blue-700"
                                    disabled={!draft.checked || !draft.startId || !draft.endId || draft.startId === draft.endId}
                                    onClick={() => {
                                        const walkway = {
                                            id: draft.id ?? crypto.randomUUID(),
                                            start_id: draft.startId,
                                            end_id: draft.endId,
                                            points: draft.points,
                                        };
                                        onSave(
                                            { ...network, walkways: [...network.walkways.filter((item) => item.id !== walkway.id), walkway] },
                                            `Saved walkway: ${markerLabel(draft.startId)} to ${markerLabel(draft.endId)}`,
                                        );
                                    }}
                                >
                                    Save walkway
                                </button>
                                {draft.id && (
                                    <button
                                        onClick={() => {
                                            if (confirm('Remove this walkway? Routes without another connection will no longer be available.'))
                                                onSave(
                                                    { ...network, walkways: network.walkways.filter((walkway) => walkway.id !== draft.id) },
                                                    'Removed a walkway',
                                                );
                                        }}
                                    >
                                        Remove walkway
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                    {draft?.kind === 'access' && (
                        <>
                            {plotScopeHint && <p role="status">{plotScopeHint}</p>}
                            {onRetryPlots && (
                                <button type="button" onClick={onRetryPlots}>
                                    Retry loading lots
                                </button>
                            )}
                            <label className="block">
                                Physical plot or apartment
                                <select
                                    name="walking_plot"
                                    value={draft.plotId}
                                    onChange={(event) => {
                                        const plotId = event.target.value;
                                        onDraftChange({
                                            ...draft,
                                            plotId,
                                            markerId: network.plot_access.find((link) => link.plot_id === plotId)?.marker_id ?? '',
                                        });
                                    }}
                                >
                                    <option value="">Choose a plot or apartment</option>
                                    {plots.map((plot) => (
                                        <option key={plot.id} value={plot.id}>
                                            {plot.path}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="block">
                                Access marker
                                <select
                                    name="walking_access"
                                    value={draft.markerId}
                                    onChange={(event) => onDraftChange({ ...draft, markerId: event.target.value })}
                                >
                                    <option value="">Choose a reachable marker</option>
                                    {markerOptions}
                                </select>
                            </label>
                            <p>
                                Choose the point where visitors should leave the walkway to reach this lot or apartment. The plot pin will not move.
                            </p>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className="bg-blue-700"
                                    disabled={!draft.markerId || !plots.some((plot) => plot.id === draft.plotId)}
                                    onClick={() =>
                                        onSave(
                                            {
                                                ...network,
                                                plot_access: [
                                                    ...network.plot_access.filter((link) => link.plot_id !== draft.plotId),
                                                    { plot_id: draft.plotId, marker_id: draft.markerId },
                                                ],
                                            },
                                            `Linked plot access to ${markerLabel(draft.markerId)}`,
                                        )
                                    }
                                >
                                    Save plot access
                                </button>
                                {network.plot_access.some((link) => link.plot_id === draft.plotId) && (
                                    <button
                                        onClick={() => {
                                            if (confirm('Remove this access link? The plot pin will remain.'))
                                                onSave(
                                                    { ...network, plot_access: network.plot_access.filter((link) => link.plot_id !== draft.plotId) },
                                                    'Removed plot access link',
                                                );
                                        }}
                                    >
                                        Remove plot access
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                    {draft?.kind === 'sketch' ? (
                        <div className="flex justify-center border-t border-[#e5ebe5] pt-3">
                            <button type="button" className="min-h-11" onClick={() => onDraftChange(null)}>
                                Cancel drawing
                            </button>
                        </div>
                    ) : (
                        draft && (
                            <button type="button" className="min-h-11" onClick={() => onDraftChange(null)}>
                                Cancel walking edit
                            </button>
                        )
                    )}
                </fieldset>
            )}
        </details>
    );
}
