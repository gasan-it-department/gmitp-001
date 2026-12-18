import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import routes from '@/routes/goodsDistribution/disposals';
import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { inputClass, programUrl, useInventoryContext } from '../Inventory/components';
import { DirectoryPanel } from '../Inventory/DirectoryLayout';

export type Option = { id: string; name: string };
export type Options = { programs: Option[]; locations: Option[]; reasons: string[]; methods: string[]; statuses: string[] };
export type Summary = {
    id: string;
    reference: string;
    status: string;
    program_name_snapshot: string;
    storage_name_snapshot: string;
    actual_disposal_on: string | null;
};
export type Listing = { data: (Summary & { lines_count: number; creator: string; created: string })[]; page: number; last: number; total: number };
export const title = (value: string) => value.replaceAll('_', ' ').replace(/^./, (s) => s.toUpperCase());
export const panel = 'rounded-lg border border-[#dfe6e1] bg-white text-sm [overflow-wrap:anywhere]';
export const primary = 'bg-[#245e4f] text-white shadow-none hover:bg-[#194c3e]';
export function Status({ status }: { status: string }) {
    const tone: Record<string, string> = {
        approved: 'bg-blue-50 text-blue-800',
        disposed: 'bg-emerald-50 text-emerald-800',
        pending: 'bg-amber-50 text-amber-900',
        returned: 'bg-orange-50 text-orange-900',
        cancelled: 'bg-red-50 text-red-800',
    };
    return (
        <span className={'inline-block rounded px-2 py-1 text-xs font-medium ' + (tone[status] ?? 'bg-gray-100')}>
            {status === 'pending' ? 'Pending approval' : title(status)}
        </span>
    );
}
export function Choices({ items }: { items: (Option | string)[] }) {
    return (
        <>
            {items.map((i) =>
                typeof i === 'string' ? (
                    <option key={i} value={i}>
                        {title(i)}
                    </option>
                ) : (
                    <option key={i.id} value={i.id}>
                        {i.name}
                    </option>
                ),
            )}
        </>
    );
}
export default function DisposalList({
    listing,
    filters,
    options,
    programId,
    prepare,
}: {
    listing: Listing;
    filters: Record<string, string>;
    options?: Options;
    programId?: string;
    prepare: boolean;
}) {
    const { slug: municipality } = useInventoryContext();
    const base = programId ? programUrl(municipality, programId) : routes.index.url({ municipality });
    const visit = (data: Record<string, string>, page = 1) =>
        router.get(base, { ...data, ...(programId ? { tab: 'disposals' } : {}), page }, { preserveScroll: true });
    const fields = options
        ? ([
              ['program_id', 'All programs', options.programs],
              ['storage_location_id', 'All locations', options.locations],
              ['status', 'All statuses', options.statuses],
              ['reason', 'All reasons', options.reasons],
          ] as const)
        : [];
    return (
        <DirectoryPanel
            label="Disposals"
            countLabel={listing.total + ' records'}
            toolbar={
                <div className="flex w-full flex-wrap items-start justify-between gap-3">
                    <form
                        className="flex min-w-0 flex-1 flex-wrap items-end gap-2 text-sm"
                        onSubmit={(e) => {
                            e.preventDefault();
                            visit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
                        }}
                    >
                        <Input
                            className="h-10 min-w-0 grow basis-56"
                            name="search"
                            aria-label="Search disposals"
                            placeholder="Reference, item or program"
                            defaultValue={filters.search ?? ''}
                        />
                        {fields.map(([key, label, items]) => (
                            <select
                                key={key}
                                aria-label={label}
                                className={inputClass + ' grow basis-40'}
                                name={key}
                                defaultValue={filters[key] ?? ''}
                            >
                                <option value="">{label}</option>
                                <Choices items={items} />
                            </select>
                        ))}
                        {options &&
                            ['from', 'to'].map((k) => (
                                <label key={k} className="min-w-0 text-xs">
                                    Created {k}
                                    <input className={inputClass + ' mt-1 block'} type="date" name={k} defaultValue={filters[k] ?? ''} />
                                </label>
                            ))}
                        <Button variant="outline" className="h-10">
                            <Search />
                            Filter
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => visit({})}>
                            Reset
                        </Button>
                    </form>
                    {prepare && (
                        <Button asChild className={primary + ' h-10'}>
                            <Link href={routes.create.url({ municipality }) + (programId ? '?program_id=' + programId : '')}>
                                <Plus />
                                New disposal
                            </Link>
                        </Button>
                    )}
                </div>
            }
        >
            <div className="grid gap-3 bg-[#f6f8f7] p-3 @min-[900px]/goods:gap-0 @min-[900px]/goods:bg-white @min-[900px]/goods:p-0">
                {listing.data.map((r) => (
                    <article
                        key={r.id}
                        className="grid grid-cols-2 gap-3 rounded-lg border border-[#e1e8e3] bg-white p-4 text-sm [overflow-wrap:anywhere] @min-[900px]/goods:grid-cols-[1.2fr_2fr_1.3fr_1fr_1fr_1fr] @min-[900px]/goods:items-center @min-[900px]/goods:rounded-none @min-[900px]/goods:border-x-0 @min-[900px]/goods:border-b-0"
                    >
                        <div>
                            <Link className="font-semibold text-[#245e4f] hover:underline" href={routes.show.url({ municipality, disposalId: r.id })}>
                                {r.reference}
                            </Link>
                            <p className="text-xs text-muted-foreground">{r.lines_count} batches</p>
                        </div>
                        <div>
                            {r.program_name_snapshot}
                            <p className="text-xs text-muted-foreground">{r.storage_name_snapshot}</p>
                        </div>
                        <div>
                            <Status status={r.status} />
                        </div>
                        {[
                            ['Prepared by', r.creator],
                            ['Created', r.created],
                            ['Disposed', r.actual_disposal_on],
                        ].map(([label, v]) => (
                            <div key={label}>
                                <p className="text-xs text-muted-foreground">{label}</p>
                                {v || '—'}
                            </div>
                        ))}
                    </article>
                ))}
                {!listing.data.length && <p className="p-8 text-center text-sm text-muted-foreground">No disposals found.</p>}
            </div>
            {listing.last > 1 && (
                <div className="flex items-center justify-end gap-2 p-3 text-sm">
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Previous page"
                        disabled={listing.page <= 1}
                        onClick={() => visit(filters, listing.page - 1)}
                    >
                        <ChevronLeft />
                    </Button>
                    {listing.page} / {listing.last}
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Next page"
                        disabled={listing.page >= listing.last}
                        onClick={() => visit(filters, listing.page + 1)}
                    >
                        <ChevronRight />
                    </Button>
                </div>
            )}
        </DirectoryPanel>
    );
}
