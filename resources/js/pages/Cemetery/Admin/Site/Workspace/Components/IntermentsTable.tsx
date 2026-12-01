import { Pagination } from '@/components/Shared/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CemeterySectionListItem, IntermentListFilters, IntermentListItem } from '@/Core/Types/Cemetery/cemetery';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import cemetery from '@/routes/cemetery';
import { Link, router } from '@inertiajs/react';
import { CalendarDays, MapPin, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openRecordFromRow } from '../../../Components/openRecordFromRow';

interface Props {
    interments: PaginatedResponse<IntermentListItem>;
    filters: IntermentListFilters;
    layout: CemeterySectionListItem[];
    municipalitySlug: string;
    siteId: string;
    siteActive: boolean;
}

const emptyFilters: IntermentListFilters = { search: null, section_id: null, block_id: null, unmapped_only: false };

export function IntermentsTable({ interments, filters, layout, municipalitySlug, siteId, siteActive }: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [loading, setLoading] = useState(false);
    const rows = interments.data;
    const blocks = filters.section_id ? (layout.find((section) => section.id === filters.section_id)?.blocks ?? []) : [];
    const hasFilters = Boolean(filters.search || filters.section_id || filters.block_id || filters.unmapped_only);
    const emptyMessage = hasFilters ? 'No active interments match your search and filters.' : 'No active interments are recorded for this site yet.';

    useEffect(() => setSearch(filters.search ?? ''), [filters.search]);

    const applyFilters = (patch: Partial<IntermentListFilters>) => {
        const next = { ...filters, search: search.trim() || null, ...patch };

        router.get(
            cemetery.admin.sites.workspace.page.url([municipalitySlug, siteId]),
            {
                tab: 'interments',
                ...(next.search && { interment_search: next.search }),
                ...(next.section_id && { interment_section_id: next.section_id }),
                ...(next.block_id && { interment_block_id: next.block_id }),
                ...(next.unmapped_only && { interment_unmapped_only: 1 }),
            },
            {
                only: ['interments', 'interment_filters'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    };

    const plotUrl = (plotId: string) => cemetery.admin.sites.plots.profile.page.url([municipalitySlug, siteId, plotId]);

    return (
        <section className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-[#dce2da] bg-white p-4 @xl:flex-row @xl:items-center @xl:justify-between">
                <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-[#e8f1ec] p-2 text-[#1c5b50]">
                        <MapPin className="h-4 w-4" />
                    </div>
                    <div>
                        <h2 className="font-semibold text-slate-900">Active Interments</h2>
                        <p className="text-sm text-slate-500">Current occupied decedent-to-plot records for this cemetery site.</p>
                    </div>
                </div>
                {siteActive && (
                    <Button asChild size="lg" className="bg-[#1c5b50] text-white hover:bg-[#16473e]">
                        <Link href={`/${municipalitySlug}/cemetery/admin/sites/${siteId}/interments/create`}>
                            <Plus className="mr-2 h-4 w-4" />
                            Create Interment
                        </Link>
                    </Button>
                )}
            </div>

            <form
                aria-label="Filter active interments"
                className="space-y-3 rounded-xl border border-[#dce2da] bg-white p-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    applyFilters({});
                }}
            >
                <fieldset disabled={loading} className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <label className="min-w-0 grow basis-48 space-y-1 text-sm font-medium">
                            <span>Search active interments</span>
                            <Input
                                type="search"
                                value={search}
                                maxLength={120}
                                placeholder="Name, lot, apartment, or niche"
                                onChange={(event) => setSearch(event.target.value)}
                                className="min-h-11"
                            />
                        </label>
                        <Button type="submit" className="min-h-11 gap-2 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                            <Search size={16} aria-hidden="true" />
                            Search
                        </Button>
                    </div>
                    <div className="grid gap-2 @md:grid-cols-2">
                        <label className="min-w-0 space-y-1 text-sm font-medium">
                            <span>Section</span>
                            <select
                                className="min-h-11 w-full rounded-md border bg-white px-3"
                                value={filters.section_id ?? ''}
                                onChange={(event) => applyFilters({ section_id: event.target.value || null, block_id: null })}
                            >
                                <option value="">All sections</option>
                                {layout.map((section) => (
                                    <option key={section.id} value={section.id}>
                                        {section.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-medium">
                            <span>Block</span>
                            <select
                                className="min-h-11 w-full rounded-md border bg-white px-3 disabled:bg-slate-50"
                                value={filters.block_id ?? ''}
                                disabled={!filters.section_id}
                                onChange={(event) => applyFilters({ block_id: event.target.value || null })}
                            >
                                <option value="">{filters.section_id ? 'All blocks' : 'Select a section first'}</option>
                                {blocks.map((block) => (
                                    <option key={block.id} value={block.id}>
                                        {block.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#dce2da] px-3 text-sm font-medium">
                            <input
                                type="checkbox"
                                className="size-4 accent-[#1c5b50]"
                                checked={filters.unmapped_only}
                                aria-describedby="unmapped-interments-help"
                                onChange={(event) => applyFilters({ unmapped_only: event.target.checked })}
                            />
                            Unmapped only
                        </label>
                        <Button
                            type="button"
                            variant="outline"
                            className="min-h-11"
                            disabled={!hasFilters && !search}
                            onClick={() => {
                                setSearch('');
                                applyFilters(emptyFilters);
                            }}
                        >
                            Clear filters
                        </Button>
                    </div>
                    <p id="unmapped-interments-help" className="text-xs text-[#52665c]">
                        An apartment pin counts for all its niches. Section and block outlines do not count as pins.
                    </p>
                </fieldset>
                <p role="status" className="text-sm text-[#52665c]">
                    {loading ? 'Loading interments...' : `Showing ${rows.length} of ${interments.meta.total} active interments`}
                </p>
            </form>
            <div className="grid gap-3 @2xl:grid-cols-2 @[64rem]:hidden">
                {rows.length === 0 && (
                    <p className="col-span-full rounded-xl border border-[#dce2da] bg-white p-5 text-center text-sm">{emptyMessage}</p>
                )}
                {rows.map((item) => (
                    <article
                        key={item.id}
                        className="flex min-w-0 cursor-pointer flex-col rounded-xl border border-[#dce2da] bg-white p-4 wrap-anywhere transition-colors focus-within:bg-[#edf4ef] hover:bg-[#edf4ef]"
                        onClick={(event) => openRecordFromRow(event, plotUrl(item.plot_id))}
                    >
                        <p className="text-xs font-semibold text-[#52665c]">{item.type_label}</p>
                        <h3 className="mt-1 font-semibold">{item.decedent_name}</h3>
                        <dl className="my-3 grid grid-cols-2 gap-3 border-t border-[#e5ebe5] pt-3 text-sm">
                            <div>
                                <dt className="text-xs text-[#52665c]">Plot</dt>
                                <dd>{item.plot_label ?? '-'}</dd>
                                <dd className="text-xs">{item.plot_type_label}</dd>
                            </div>
                            <div>
                                <dt className="text-xs text-[#52665c]">Date</dt>
                                <dd>{item.interment_date_label ?? '-'}</dd>
                            </div>
                            <div className="col-span-full">
                                <dt className="text-xs text-[#52665c]">Section / Block</dt>
                                <dd>
                                    {item.section_name ?? '-'} / {item.block_name ?? '-'}
                                </dd>
                            </div>
                            {item.notes && (
                                <div className="col-span-full">
                                    <dt className="text-xs text-[#52665c]">Notes</dt>
                                    <dd>{item.notes}</dd>
                                </div>
                            )}
                        </dl>
                        <div className="mt-auto flex flex-wrap gap-2">
                            <Button asChild size="lg" className="min-h-11 flex-1 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                                <Link href={plotUrl(item.plot_id)}>View Plot</Link>
                            </Button>
                            <Button asChild variant="outline" size="lg" className="min-h-11 flex-1 text-[#1c5b50]">
                                <Link href={cemetery.admin.decedents.profile.page.url([municipalitySlug, item.decedent_id])}>View Decedent</Link>
                            </Button>
                        </div>
                    </article>
                ))}
            </div>
            <div className="hidden overflow-hidden rounded-xl border border-[#dce2da] bg-white @[64rem]:block">
                <Table>
                    <TableHeader className="bg-slate-50">
                        <TableRow>
                            <TableHead>Decedent</TableHead>
                            <TableHead>Plot</TableHead>
                            <TableHead>Section / Block</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Notes</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="h-32 text-center text-sm text-slate-500">
                                    {emptyMessage}
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((interment) => (
                                <TableRow
                                    key={interment.id}
                                    className="cursor-pointer transition-colors focus-within:bg-[#edf4ef] hover:bg-[#edf4ef]"
                                    onClick={(event) => openRecordFromRow(event, plotUrl(interment.plot_id))}
                                >
                                    <TableCell>
                                        <Link
                                            href={cemetery.admin.decedents.profile.page.url([municipalitySlug, interment.decedent_id])}
                                            className="font-medium text-slate-900 hover:text-indigo-700"
                                        >
                                            {interment.decedent_name}
                                        </Link>
                                    </TableCell>
                                    <TableCell>
                                        <Link href={plotUrl(interment.plot_id)} className="font-medium text-[#1c5b50] underline underline-offset-2">
                                            {interment.plot_label ?? 'View Plot'}
                                        </Link>
                                        {interment.plot_type_label && <p className="text-xs text-slate-500">{interment.plot_type_label}</p>}
                                    </TableCell>
                                    <TableCell className="text-sm text-slate-600">
                                        {interment.section_name ?? '-'} / {interment.block_name ?? '-'}
                                    </TableCell>
                                    <TableCell>
                                        <span className="inline-flex items-center gap-1 text-sm text-slate-700">
                                            <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                                            {interment.interment_date_label ?? '-'}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
                                            {interment.type_label}
                                        </span>
                                    </TableCell>
                                    <TableCell className="max-w-xs truncate text-sm text-slate-500">{interment.notes ?? '-'}</TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
            <Pagination links={interments.meta.links} />
        </section>
    );
}
