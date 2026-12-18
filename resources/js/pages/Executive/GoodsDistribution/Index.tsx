import { Button } from '@/components/ui/button';
import executive from '@/routes/executive';
import { router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Boxes,
    CalendarDays,
    ClipboardList,
    FileSpreadsheet,
    FileText,
    Filter,
    LayoutDashboard,
    PackageCheck,
    RefreshCw,
    TriangleAlert,
    Truck,
    Users,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import ExecutiveLayout from '../Layout';

type MapNames = Record<string, string>;
type Stock = { id: string; name: string; code: string; base_unit: string; balance: string; reserved: string; available: string; with_staff: string };
type Amount = { program_id: string | null; item_id: string; base_unit: string; quantity: string };
type Props = {
    filters: MapNames;
    today: string;
    asOf: string;
    options: { programs: MapNames; items: MapNames; storage_locations: MapNames };
    inventory: {
        pendingDates: number;
        stock: Stock[];
        received: Amount[];
        expiry: (Amount & { id: string; receipt_number: string; batch_reference: string | null; storage_location_id: string; expires_on: string })[];
    };
    distribution: {
        people: number;
        releases: number;
        bulk: number;
        entries: number | null;
        missing: number | null;
        outstanding: number;
        closed: number;
        places: string[];
        rows: { item: string; unit: string; month: string; program: string; place: string; total: string; bulk: string; individual: string }[];
    };
    disposals: null | { pending: number; held: number; completed: number; lines: (Amount & { reason: string })[] };
};
const box = 'rounded-lg border border-[#dce5df] bg-white';
const input = 'block mt-1 h-10 w-full min-w-0 rounded-md border border-[#d5e0d9] bg-white px-2 text-sm text-[#233e36]';
const num = (n: string | number) => Number(n).toLocaleString('en-PH', { maximumFractionDigits: 3 });
const amount = (n: string | number, unit: string) => num(n) + ' ' + (unit === 'piece' ? (Number(n) === 1 ? 'piece' : 'pieces') : unit);
const milli = (v: string) => Math.round(Number(v) * 1000);
const dateLabel = (value: string, monthOnly = false) =>
    new Intl.DateTimeFormat('en-PH', {
        month: 'short',
        ...(monthOnly ? {} : { day: 'numeric' }),
        year: 'numeric',
        timeZone: 'Asia/Manila',
    }).format(new Date(monthOnly ? value + '-01' : value));
const sections = [
    { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'Inventory', label: 'Stock', icon: Boxes },
    { id: 'Distribution', label: 'Distribution', icon: Truck },
    { id: 'Expiry', label: 'Expiry', icon: TriangleAlert },
    { id: 'Disposals', label: 'Disposals', icon: ClipboardList },
] as const;
type Section = (typeof sections)[number]['id'];

function SectionLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
    return (
        <Button variant="ghost" onClick={onClick} className="h-10 px-2 text-[#245e4f] hover:bg-[#e8f0eb] hover:text-[#194c3e]">
            {children}
            <ArrowRight />
        </Button>
    );
}

function Table({ columns, rows }: { columns: string[]; rows: string[][] }) {
    return (
        <div className={box + ' overflow-hidden'}>
            <table className="block w-full table-fixed text-left tabular-nums @min-[760px]/report:table">
                <thead className="hidden bg-[#eef4f1] text-xs text-[#53675f] @min-[760px]/report:table-header-group">
                    <tr>
                        {columns.map((c, i) => (
                            <th key={c} className={'px-4 py-3 font-medium ' + (!i ? 'w-[26%]' : '')}>
                                {c}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="block divide-y divide-[#e3ebe6] @min-[760px]/report:table-row-group">
                    {rows.map((row, i) => (
                        <tr key={i} className="grid grid-cols-2 gap-3 p-4 hover:bg-[#fafcfb] @min-[760px]/report:table-row">
                            {row.map((v, j) => (
                                <td key={j} className={'@min-[760px]/report:px-4 @min-[760px]/report:py-3 ' + (!j ? 'col-span-2 font-semibold' : '')}>
                                    <span className="block text-xs font-normal text-[#63756e] @min-[760px]/report:hidden">{columns[j]}</span>
                                    {v}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
            {!rows.length && <p className="p-6 text-center text-[#60716a]">No matching records.</p>}
        </div>
    );
}
function Bars({ title, rows, unit }: { title: string; rows: [string, number][]; unit: string }) {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return (
        <section className={box + ' min-w-0 p-5'}>
            <h3 className="mb-4 font-semibold">{title}</h3>
            <div className="max-h-80 space-y-4 overflow-y-auto">
                {rows.map(([name, value], i) => (
                    <div key={name}>
                        <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs">
                            <span>{name}</span>
                            <strong className="tabular-nums">{amount(value / 1000, unit)}</strong>
                        </div>
                        <div className="h-2 overflow-hidden rounded-sm bg-[#edf2ef]">
                            <div
                                className="h-full rounded-sm"
                                style={{ width: (value / max) * 100 + '%', background: ['#276653', '#477999', '#bb772b'][i % 3] }}
                            />
                        </div>
                    </div>
                ))}
                {!rows.length && <p className="text-muted-foreground">No matching activity.</p>}
            </div>
        </section>
    );
}

export default function Index({ filters: f, options: o, inventory: i, distribution: d, disposals: p, asOf, today }: Props) {
    const { currentMunicipality, errors } = usePage<{ currentMunicipality: { slug: string; name: string }; errors: MapNames }>().props;
    const municipality = currentMunicipality.slug;
    const url = executive.goods.url({ municipality });
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState<Section>('Overview');
    const [selected, setSelected] = useState('');
    const [search, setSearch] = useState('');
    const [dates, setDates] = useState({ from: f.from, to: f.to });
    const [period, setPeriod] = useState(f.from === today.slice(0, 4) + '-01-01' && f.to === today ? 'year' : '');
    const sectionNav = useRef<HTMLElement>(null);
    const openSection = (section: Section) => {
        setTab(section);
        requestAnimationFrame(() => sectionNav.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus());
    };
    const visit = (query: MapNames) => router.get(url, query, { onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    const expired = i.expiry.filter((r) => r.expires_on < today).length;
    const expiring = i.expiry.length - expired;
    const programs = (id: string | null) => (id ? o.programs[id] : 'Unassigned');
    const items = new Map<string, string>();
    for (const r of [...i.received, ...(p?.lines ?? [])]) items.set(r.item_id, r.base_unit);
    for (const r of i.stock) items.set(r.id, r.base_unit);
    for (const r of d.rows) items.set(r.item, r.unit);
    const id = items.has(selected) ? selected : (d.rows[0]?.item ?? items.keys().next().value);
    const unit = items.get(id) ?? '';
    const rows = d.rows.filter((r) => r.item === id && r.unit === unit);
    function group(key: 'month' | 'program' | 'place'): [string, number][] {
        const map = new Map<string, number>();
        for (const row of rows) map.set(row[key], (map.get(row[key]) ?? 0) + milli(row.total));
        return Array.from(map)
            .sort(([a, x], [b, y]) => (key === 'month' ? a.localeCompare(b) : y - x))
            .map(([k, n]) => [key === 'program' ? programs(k) : key === 'month' ? dateLabel(k, true) : k, n]);
    }
    const stock = i.stock.find((r) => r.id === id);
    const received = i.received.filter((r) => r.item_id === id && r.base_unit === unit).reduce((n, r) => n + milli(r.quantity), 0);
    const distributed = rows.reduce((n, r) => n + milli(r.total), 0);
    const disposalReasons = new Map<string, number>();
    for (const line of p?.lines ?? [])
        if (line.item_id === id && line.base_unit === unit)
            disposalReasons.set(line.reason, (disposalReasons.get(line.reason) ?? 0) + milli(line.quantity));
    const picker = (
        <label className="block max-w-md text-xs font-medium text-[#53675f]">
            Supply to show
            <select className={input} value={id ?? ''} onChange={(e) => setSelected(e.target.value)}>
                {Array.from(items.keys()).map((k) => (
                    <option key={k} value={k}>
                        {o.items[k]}
                    </option>
                ))}
            </select>
        </label>
    );
    const selectors = [
        ['Program', 'program_id', o.programs],
        ['Warehouse', 'location_id', o.storage_locations],
        ['Item', 'item_id', o.items],
        ['Barangay', 'barangay', Object.fromEntries([...d.places, ...(f.barangay ? [f.barangay] : [])].map((v) => [v, v]))],
    ] as const;
    const appliedFilters = selectors.flatMap(([, key, options]) => (f[key] && options[f[key]] ? [options[f[key]]] : []));
    const alerts = (
        [
            { count: expired, label: 'Expired stock batches', section: 'Expiry', icon: TriangleAlert, tone: 'text-red-800' },
            { count: expiring, label: 'Batches expiring in 30 days', section: 'Expiry', icon: CalendarDays, tone: 'text-amber-900' },
            { count: d.outstanding, label: 'Field dispatches still open', section: 'Distribution', icon: Truck, tone: 'text-[#334f65]' },
            { count: p?.pending ?? 0, label: 'Disposals awaiting approval', section: 'Disposals', icon: ClipboardList, tone: 'text-amber-900' },
            { count: p?.held ?? 0, label: 'Disposals approved or returned', section: 'Disposals', icon: ClipboardList, tone: 'text-[#334f65]' },
        ] as const
    ).filter(({ count }) => count > 0);
    return (
        <ExecutiveLayout
            title="Goods Distribution"
            actions={
                <>
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Refresh dashboard"
                        title="Refresh dashboard"
                        disabled={busy}
                        onClick={() => visit(f)}
                    >
                        <RefreshCw className={busy ? 'animate-spin' : ''} />
                    </Button>
                    {(['pdf', 'xlsx'] as const).map((format) => (
                        <Button key={format} variant="outline" asChild>
                            <a
                                href={executive.report.url({ municipality, format }, { query: f })}
                                aria-label={format === 'pdf' ? 'Download PDF report' : 'Download Excel report'}
                            >
                                {format === 'pdf' ? <FileText /> : <FileSpreadsheet />}
                                {format === 'pdf' ? 'PDF' : 'Excel'}
                            </a>
                        </Button>
                    ))}
                </>
            }
        >
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#dce5df] py-3">
                <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                        <CalendarDays className="size-4 shrink-0 text-[#537166]" />
                        {currentMunicipality.name} · {dateLabel(f.from)} to {dateLabel(f.to)}
                    </p>
                    {appliedFilters.length > 0 && <p className="mt-1 text-xs text-[#52685e]">{appliedFilters.join(' · ')}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[#52685e]">
                        Updated {new Date(asOf).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                    <Button
                        variant="outline"
                        className="h-10 bg-white shadow-none"
                        aria-expanded={filtersOpen}
                        aria-controls="executive-report-filters"
                        onClick={() => setFiltersOpen(!filtersOpen)}
                    >
                        <Filter /> {filtersOpen ? 'Hide filters' : 'Filters'}
                    </Button>
                </div>
            </div>
            <form
                id="executive-report-filters"
                key={JSON.stringify(f)}
                className={
                    box +
                    (filtersOpen ? ' grid' : ' hidden') +
                    ' grid-cols-1 items-end gap-3 p-4 text-xs font-medium text-[#53675f] @min-[410px]/report:grid-cols-2 @min-[850px]/report:grid-cols-4'
                }
                onSubmit={(e) => {
                    e.preventDefault();
                    visit(Object.fromEntries(Array.from(new FormData(e.currentTarget)).filter(([, v]) => v)) as MapNames);
                }}
            >
                {selectors.map(([label, key, map]) => (
                    <label key={key}>
                        {label}
                        <select className={input} name={key} defaultValue={f[key] ?? ''}>
                            <option value="">All</option>
                            {Object.entries(map).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>
                    </label>
                ))}
                <label>
                    Reporting period
                    <select
                        className={input}
                        value={period}
                        onChange={(e) => {
                            const v = e.target.value;
                            setPeriod(v);
                            if (!v) return;
                            const year = today.slice(0, 4);
                            if (v === 'year') setDates({ from: year + '-01-01', to: today });
                            if (v === 'last') setDates({ from: Number(year) - 1 + '-01-01', to: Number(year) - 1 + '-12-31' });
                            if (v === 'month') setDates({ from: today.slice(0, 7) + '-01', to: today });
                        }}
                    >
                        <option value="">Custom dates</option>
                        <option value="year">This year</option>
                        <option value="month">This month</option>
                        <option value="last">Last year</option>
                    </select>
                </label>
                {(['from', 'to'] as const).map((k) => (
                    <label key={k} className="capitalize">
                        {k}
                        <input
                            className={input}
                            type="date"
                            name={k}
                            required
                            max={k === 'from' ? dates.to : today}
                            value={dates[k]}
                            onChange={(e) => {
                                setPeriod('');
                                setDates({ ...dates, [k]: e.target.value });
                            }}
                        />
                    </label>
                ))}
                <div className="flex flex-wrap gap-1">
                    <Button disabled={busy} className="h-10 grow bg-[#245e4f] text-white shadow-none hover:bg-[#194c3e]">
                        <Filter />
                        Apply filters
                    </Button>
                    <Button variant="ghost" type="button" onClick={() => visit({})}>
                        Reset
                    </Button>
                </div>
            </form>
            {i.pendingDates > 0 && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Receipts awaiting a confirmed date: {num(i.pendingDates)}. Their stock is counted, but they are excluded from period receipt totals.
            </p>}
            {Object.values(errors ?? {}).map((error) => (
                <p key={error} role="alert" className="text-red-700">
                    {error}
                </p>
            ))}
            <nav aria-label="Executive reports" ref={sectionNav} className="flex flex-wrap gap-1 border-b border-[#dce5df]">
                {sections.map(({ id, label, icon: Icon }) => (
                    <button
                        type="button"
                        key={id}
                        aria-current={tab === id ? 'page' : undefined}
                        className={
                            'inline-flex min-h-11 items-center gap-2 border-b-2 px-2.5 py-2.5 font-medium sm:px-4 ' +
                            (tab === id ? 'border-[#245e4f] bg-[#e8f0eb] text-[#194c3e]' : 'border-transparent text-[#53675f] hover:bg-white')
                        }
                        onClick={() => setTab(id)}
                    >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </nav>
            {tab === 'Overview' && (
                <>
                    <section aria-labelledby="activity-heading">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h2 id="activity-heading" className="text-base font-semibold">
                                Distribution in this period
                            </h2>
                            <SectionLink onClick={() => openSection('Distribution')}>View distribution</SectionLink>
                        </div>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-y border-[#dce5df] py-4 @min-[740px]/report:grid-cols-4">
                            {(
                                [
                                    ['Individual handovers', d.releases, PackageCheck],
                                    ['Individual recipients recorded', d.people, Users],
                                    ['Field dispatches with reports', d.bulk, Truck],
                                    ['Field recipient entries', d.entries, ClipboardList],
                                ] as const
                            ).map(([label, value, Icon]) => (
                                <div key={label} className="flex min-w-0 flex-col gap-1.5">
                                    <dt className="order-2 max-w-56 text-sm text-[#53675f]">{label}</dt>
                                    <dd className="order-1 flex flex-wrap items-center gap-2 text-2xl font-semibold tabular-nums">
                                        <Icon className="size-4 shrink-0 text-[#477463]" aria-hidden="true" />
                                        {value === null ? <span className="text-sm font-medium">Not available</span> : num(value)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <p className="mt-2 text-xs text-[#53675f]">
                            Repeat individual handovers count once per recipient record. Field entries are list entries, not a count of unique people.
                            {d.missing !== null &&
                                d.missing > 0 &&
                                ` ${num(d.missing)} reported field ${d.missing === 1 ? 'dispatch has' : 'dispatches have'} no recipient list.`}
                        </p>
                    </section>
                    <div className="grid min-w-0 gap-x-8 gap-y-5 @min-[880px]/report:grid-cols-[3fr_2fr]">
                        <section aria-labelledby="stock-heading" className="min-w-0">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h2 id="stock-heading" className="text-base font-semibold">
                                    Supplies ready to give
                                </h2>
                                <SectionLink onClick={() => openSection('Inventory')}>View all stock</SectionLink>
                            </div>
                            <Table
                                columns={['Supply', 'In warehouse', 'Ready to give']}
                                rows={i.stock.slice(0, 5).map((r) => [r.name, amount(r.balance, r.base_unit), amount(r.available, r.base_unit)])}
                            />
                            <p className="mt-2 text-xs text-[#53675f]">
                                Stock as of {dateLabel(today)}.{i.stock.length > 5 ? ` Showing 5 of ${num(i.stock.length)} supplies.` : ''}
                            </p>
                        </section>
                        <section aria-labelledby="attention-heading" className="min-w-0">
                            <h2 id="attention-heading" className="mb-3 flex min-h-10 items-center gap-2 text-base font-semibold">
                                <TriangleAlert className="size-4 text-amber-800" aria-hidden="true" /> Needs attention
                            </h2>
                            {alerts.length > 0 ? (
                                <ul className={box + ' divide-y divide-[#e3ebe6]'}>
                                    {alerts.map(({ count, label, section, icon: Icon, tone }) => (
                                        <li key={label}>
                                            <button
                                                type="button"
                                                onClick={() => openSection(section)}
                                                className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-[#f8faf9]"
                                            >
                                                <Icon className={'size-4 shrink-0 ' + tone} aria-hidden="true" />
                                                <span className="min-w-0 flex-1">{label}</span>
                                                <strong className={'tabular-nums ' + tone}>{num(count)}</strong>
                                                <ArrowRight className="size-4 shrink-0 text-[#53675f]" aria-hidden="true" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="border-y border-[#dce5df] py-4 text-[#53675f]">No alerts for the selected supplies.</p>
                            )}
                            {!p && <p className="mt-2 text-xs text-[#53675f]">Disposal figures are not available.</p>}
                        </section>
                    </div>
                    <section aria-labelledby="trend-heading" className="space-y-3 border-t border-[#dce5df] pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 id="trend-heading" className="text-base font-semibold">
                                Distribution over time
                            </h2>
                            {items.size > 0 && picker}
                        </div>
                        <Bars title={id ? o.items[id] : 'Monthly distribution'} unit={unit} rows={group('month')} />
                    </section>
                </>
            )}
            {tab === 'Inventory' && (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold">Warehouse stock today</h2>
                            <p className="mt-1 text-xs text-[#53675f]">Current stock is not limited by the report dates or barangay.</p>
                        </div>
                        <input
                            type="search"
                            aria-label="Search stock"
                            placeholder="Search name or code"
                            className={input + ' max-w-xs'}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <Table
                        columns={['Supply', 'In warehouse', 'Set aside', 'Ready to give', 'With field staff']}
                        rows={i.stock
                            .filter((r) => (r.name + ' ' + r.code).toLowerCase().includes(search.toLowerCase()))
                            .map((r) => [o.items[r.id], ...[r.balance, r.reserved, r.available, r.with_staff].map((n) => amount(n, r.base_unit))])}
                    />
                    {items.size > 0 && (
                        <>
                            {picker}
                            <div className="grid gap-4 @min-[720px]/report:grid-cols-2">
                                <Bars
                                    title="Stock today"
                                    unit={unit}
                                    rows={
                                        stock
                                            ? [
                                                  ['In warehouse', milli(stock.balance)],
                                                  ['Ready to give', milli(stock.available)],
                                                  ['Set aside', milli(stock.reserved)],
                                              ]
                                            : []
                                    }
                                />
                                <Bars
                                    title={f.barangay ? 'Receipts and handovers (different areas)' : 'Supplies received and given'}
                                    unit={unit}
                                    rows={[
                                        [f.barangay ? 'Received across barangays (new stock only)' : 'Received (new stock only)', received],
                                        [f.barangay ? 'Given in ' + f.barangay : 'Given', distributed],
                                    ]}
                                />
                            </div>
                        </>
                    )}
                </>
            )}
            {tab === 'Distribution' && (
                <>
                    <div>
                        <h2 className="text-base font-semibold">Goods given out</h2>
                        <p className="mt-1 text-sm text-[#53675f]">
                            {num(d.releases)} individual handovers · {num(d.bulk)} field dispatches with reports
                        </p>
                        <p className="mt-1 text-xs text-[#53675f]">
                            Across all barangays: {num(d.outstanding)} field dispatches still open today · {num(d.closed)} closed in this period.
                        </p>
                    </div>
                    {items.size > 0 && picker}
                    <div className="grid gap-4 @min-[720px]/report:grid-cols-3">
                        <Bars title="Monthly distribution" unit={unit} rows={group('month')} />
                        <Bars title="By barangay" unit={unit} rows={group('place')} />
                        <Bars title="By program" unit={unit} rows={group('program')} />
                    </div>
                    <Table
                        columns={['Program', 'Month', 'Barangay', 'Individual handovers', 'Reported by field teams', 'Total given']}
                        rows={rows.map((r) => [
                            programs(r.program),
                            dateLabel(r.month, true),
                            r.place,
                            amount(r.individual, r.unit),
                            amount(r.bulk, r.unit),
                            amount(r.total, r.unit),
                        ])}
                    />
                </>
            )}
            {tab === 'Expiry' && (
                <>
                    <h2 className="text-base font-semibold">Expired and expiring stock</h2>
                    <p className="text-sm text-[#53675f]">
                        {num(expired)} expired batches · {num(expiring)} batches expiring in the next 30 days
                    </p>
                    <Table
                        columns={['Supply', 'Program', 'Warehouse', 'Receipt / batch', 'Expiry', 'In warehouse']}
                        rows={i.expiry.map((r) => [
                            o.items[r.item_id],
                            programs(r.program_id),
                            o.storage_locations[r.storage_location_id],
                            [r.receipt_number, r.batch_reference].filter(Boolean).join(' / '),
                            (r.expires_on < today ? 'Expired · ' : '') + dateLabel(r.expires_on),
                            amount(r.quantity, r.base_unit),
                        ])}
                    />
                </>
            )}
            {tab === 'Disposals' &&
                (p ? (
                    <>
                        <h2 className="text-base font-semibold">Goods marked for disposal</h2>
                        <p>
                            {num(p.completed)} completed in this period · {num(p.pending)} awaiting approval · {num(p.held)} approved or returned
                        </p>
                        {items.size > 0 && picker}
                        <Bars title="Disposed by reason" unit={unit} rows={Array.from(disposalReasons)} />
                        <Table
                            columns={['Item', 'Program', 'Reason', 'Disposed']}
                            rows={p.lines.map((l) => [
                                o.items[l.item_id],
                                programs(l.program_id),
                                l.reason.replaceAll('_', ' '),
                                amount(l.quantity, l.base_unit),
                            ])}
                        />
                    </>
                ) : (
                    <p>Disposal reporting is not available yet.</p>
                ))}
        </ExecutiveLayout>
    );
}
