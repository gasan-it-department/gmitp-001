import axios from 'axios';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';

export type MapTarget = { id: string; kind: string; label: string; parent_id: string | null };
export type MapArea = { sectionId: string; blockId: string };

type SearchResult = {
    name: string;
    plot_id: string;
    decedent_id: string | null;
    plot_label: string;
    section_name: string | null;
    block_name: string | null;
};

export function CemeteryMapSearch({
    areaOnly = false,
    hidden = false,
    endpoint,
    targets,
    area,
    onAreaChange,
    disabled,
    locationRevision,
    onClearSelection,
    onSelect,
}: {
    areaOnly?: boolean;
    hidden?: boolean;
    endpoint: string;
    targets: MapTarget[];
    area: MapArea;
    onAreaChange: (area: MapArea) => boolean;
    disabled: boolean;
    locationRevision: number;
    onClearSelection: () => void;
    onSelect: (id: string) => void;
}) {
    const [search, setSearch] = useState('');
    const [unmappedOnly, setUnmappedOnly] = useState(false);
    const [submitted, setSubmitted] = useState<{ text: string; area: MapArea; unmappedOnly: boolean } | null>(null);
    const [results, setResults] = useState<SearchResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState('');
    const revision = submitted?.unmappedOnly ? locationRevision : 0;

    useEffect(() => {
        if (areaOnly || hidden || !submitted) return;
        const request = new AbortController();
        setSearching(true);
        setError('');
        axios
            .get<{ data: SearchResult[] }>(endpoint, {
                params: {
                    search: submitted.text || undefined,
                    section_id: submitted.area.sectionId || undefined,
                    block_id: submitted.area.blockId || undefined,
                    unmapped_only: submitted.unmappedOnly ? 1 : undefined,
                },
                signal: request.signal,
            })
            .then(({ data }) => {
                if (!request.signal.aborted) setResults(data.data);
            })
            .catch(() => {
                if (!request.signal.aborted) {
                    setResults([]);
                    setError('Unable to load results. Try searching again.');
                }
            })
            .finally(() => {
                if (!request.signal.aborted) setSearching(false);
            });
        return () => request.abort();
    }, [areaOnly, hidden, endpoint, submitted, revision]);

    if (hidden) return null;

    const clearResults = () => {
        setSubmitted(null);
        setResults([]);
        setError('');
        setSearching(false);
        onClearSelection();
    };
    const byLabel = (a: MapTarget, b: MapTarget) => a.label.localeCompare(b.label, undefined, { numeric: true });
    const sections = targets.filter((target) => target.kind === 'section').sort(byLabel);
    const blocks = targets.filter((target) => target.kind === 'block' && target.parent_id === area.sectionId).sort(byLabel);
    const scoped = Boolean(area.sectionId || area.blockId || unmappedOnly);
    const text = search.trim();
    const canSearch = text ? text.length >= 2 || /^\d$/.test(text) : scoped;

    return (
        <>
            <form
                className={areaOnly ? 'cemetery-map-section' : 'cemetery-map-section cemetery-map-search-form'}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (disabled || searching || !canSearch) return;
                    onClearSelection();
                    setResults([]);
                    setSearching(true);
                    setSubmitted({ text, area, unmappedOnly });
                }}
            >
                <fieldset className="min-w-0 space-y-3" disabled={disabled}>
                    {!areaOnly && (
                        <label className="block">
                            Find a decedent or plot
                            <input
                                value={search}
                                type="search"
                                enterKeyHint="search"
                                maxLength={120}
                                placeholder="Name, registry no. or lot number"
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    clearResults();
                                }}
                            />
                        </label>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                            Section
                            <select
                                name="section_id"
                                value={area.sectionId}
                                onChange={(e) => {
                                    if (onAreaChange({ sectionId: e.target.value, blockId: '' })) clearResults();
                                }}
                            >
                                <option value="">All sections</option>
                                {sections.map((section) => (
                                    <option key={section.id} value={section.id}>
                                        {section.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="block">
                            Block
                            <select
                                name="block_id"
                                value={area.blockId}
                                disabled={!area.sectionId}
                                onChange={(e) => {
                                    if (onAreaChange({ ...area, blockId: e.target.value })) clearResults();
                                }}
                            >
                                <option value="">{area.sectionId ? 'All blocks' : areaOnly ? 'Select a section first' : 'Section first'}</option>
                                {blocks.map((block) => (
                                    <option key={block.id} value={block.id}>
                                        {block.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {!areaOnly && (
                        <>
                            <label className="cemetery-map-search-unmapped flex min-h-8 items-center gap-2">
                                <input
                                    type="checkbox"
                                    name="unmapped_only"
                                    checked={unmappedOnly}
                                    onChange={(e) => {
                                        setUnmappedOnly(e.target.checked);
                                        clearResults();
                                    }}
                                />
                                Unmapped only
                            </label>
                            <div className="cemetery-map-search-actions flex flex-wrap gap-2">
                                <button
                                    type="submit"
                                    className="inline-flex min-h-11 items-center justify-center gap-2 bg-blue-700"
                                    disabled={searching || !canSearch}
                                >
                                    <Search aria-hidden="true" size={16} />
                                    {searching ? 'Searching...' : 'Search'}
                                </button>
                                {scoped && (
                                    <button
                                        type="button"
                                        className="min-h-11"
                                        onClick={() => {
                                            if (!onAreaChange({ sectionId: '', blockId: '' })) return;
                                            setUnmappedOnly(false);
                                            clearResults();
                                        }}
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                            {unmappedOnly && <p>Lots without a saved pin. A section or block location does not count.</p>}
                        </>
                    )}
                </fieldset>
            </form>
            {!areaOnly && (
                <>
                    <div className="cemetery-map-results" aria-live="polite" aria-busy={searching}>
                        {submitted && !searching && !results.length && !error && <p>No records match this search and filters.</p>}
                        {error && <p role="status">{error}</p>}
                        {results.map((result) => (
                            <button
                                type="button"
                                className="cemetery-map-result wrap-anywhere"
                                key={`${result.plot_id}-${result.decedent_id ?? 'plot'}`}
                                disabled={disabled || searching}
                                onClick={() => onSelect(result.plot_id)}
                            >
                                <span>{result.name}</span>
                                <span className="mt-0.5 block font-normal text-[#52665c]">
                                    {[result.section_name, result.block_name, result.decedent_id ? result.plot_label : null]
                                        .filter(Boolean)
                                        .join(' / ')}
                                </span>
                            </button>
                        ))}
                    </div>
                    {results.length >= 20 && <p>Showing up to 20 lots and 20 decedent matches. Narrow the search for more specific results.</p>}
                </>
            )}
        </>
    );
}
