import { Pagination } from '@/components/Shared/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ReportFilterOption, SelectOption } from '@/Core/Types/Cemetery/cemetery';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Download, Filter, X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { CemeteryWorkspaceHeading } from '../Components/CemeteryWorkspaceHeading';

export type ReportFilters = Record<string, string | number | null | undefined>;
const panel = 'min-w-0 rounded-xl border border-[#dce2da] bg-white';
const primary = 'bg-[#1c5b50] text-white hover:bg-[#16473e]';
const field = 'min-h-11 w-full min-w-0 rounded-md border border-[#dce2da] bg-white px-3 text-sm';

export function ReportHeader({
    title,
    description,
    backHref,
    exportHref,
}: {
    title: string;
    description: string;
    backHref: string;
    exportHref?: string;
}) {
    return (
        <div className="space-y-2">
            <Link href={backHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#1c5b50] hover:underline">
                <ArrowLeft size={16} aria-hidden="true" />
                Back to reports
            </Link>
            <CemeteryWorkspaceHeading area="Reports" title={title} description={description}>
                {exportHref && (
                    <Button asChild className={`min-h-11 w-full @md:w-auto ${primary}`}>
                        <a href={exportHref}>
                            <Download aria-hidden="true" />
                            Export Excel
                        </a>
                    </Button>
                )}
            </CemeteryWorkspaceHeading>
        </div>
    );
}

export function SummaryCards({
    items,
}: {
    items: { label: string; value: number | string; tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky' }[];
}) {
    const tones = {
        slate: 'text-[#183e37]',
        emerald: 'text-emerald-800',
        amber: 'text-amber-800',
        rose: 'text-rose-800',
        sky: 'text-sky-800',
    };

    return (
        <dl aria-label="Report summary" className="grid grid-cols-2 gap-2 @md:gap-3 @4xl:grid-cols-4">
            {items.map((item) => (
                <div key={item.label} className={`${panel} p-3 sm:p-4`}>
                    <dt className="text-xs font-medium text-[#52665c]">{item.label}</dt>
                    <dd className={`mt-1 text-xl font-semibold wrap-anywhere tabular-nums sm:text-2xl ${tones[item.tone ?? 'slate']}`}>
                        {item.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function FilterPanel({ children, onApply, onClear }: { children: ReactNode; onApply: () => void; onClear: () => void }) {
    const heading = useId();

    return (
        <form
            aria-labelledby={heading}
            className={`${panel} space-y-4 p-4 sm:p-5`}
            onSubmit={(event) => {
                event.preventDefault();
                onApply();
            }}
        >
            <div>
                <h2 id={heading} className="font-semibold">
                    Filters
                </h2>
                <p className="mt-1 text-sm text-[#52665c]">Apply filters to update the results and the Excel export.</p>
            </div>
            <div className="grid gap-3 @lg:grid-cols-2 @5xl:grid-cols-4">{children}</div>
            <div className="flex flex-wrap gap-2 border-t border-[#e5ebe5] pt-3">
                <Button type="submit" className={`min-h-11 ${primary}`}>
                    <Filter aria-hidden="true" />
                    Apply Filters
                </Button>
                <Button type="button" variant="outline" className="min-h-11 border-[#dce2da] text-[#1c5b50] hover:bg-[#edf4ef]" onClick={onClear}>
                    <X aria-hidden="true" />
                    Clear
                </Button>
            </div>
        </form>
    );
}

export function ReportSelect<T extends string>({
    label,
    value,
    options,
    onChange,
    allLabel = 'All',
    includeEmptyOption = true,
}: {
    label: string;
    value: T | string | null;
    options: SelectOption<T>[] | ReportFilterOption[];
    onChange: (value: string | null) => void;
    allLabel?: string;
    includeEmptyOption?: boolean;
}) {
    const id = useId();

    return (
        <div className="min-w-0 space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <select id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value || null)} className={field}>
                {includeEmptyOption && <option value="">{allLabel}</option>}
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

export function ReportInput({
    label,
    value,
    type = 'text',
    onChange,
}: {
    label: string;
    value: string | number | null;
    type?: string;
    onChange: (value: string) => void;
}) {
    const id = useId();

    return (
        <div className="min-w-0 space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <Input id={id} className={field} value={value ?? ''} type={type} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

type ReportColumn<T> = { label: string; render: (row: T) => ReactNode };

export function ReportResults<T>({
    rows,
    rowKey,
    columns,
    emptyMessage,
}: {
    rows: PaginatedResponse<T>;
    rowKey: (row: T) => string;
    columns: [ReportColumn<T>, ...ReportColumn<T>[]];
    emptyMessage: string;
}) {
    const heading = useId();
    const [primaryColumn, ...details] = columns;
    const { from, to, total, last_page, links } = rows.meta;

    return (
        <section aria-labelledby={heading} className={panel}>
            <header className="border-b border-[#e5ebe5] p-4 sm:px-5">
                <h2 id={heading} className="font-semibold">
                    Report results
                </h2>
                <p className="mt-1 text-sm text-[#52665c]">
                    {rows.data.length ? `Showing ${from} to ${to} of ${total.toLocaleString()} records` : 'No records on this page'}
                </p>
            </header>
            {rows.data.length ? (
                <>
                    <ul aria-label="Report records" className="grid gap-3 p-3 sm:p-4 @2xl:grid-cols-2 @5xl:hidden">
                        {rows.data.map((row) => (
                            <li key={rowKey(row)} className="min-w-0 rounded-lg border border-[#dce2da] bg-[#fafbf7] p-3 wrap-anywhere">
                                <h3 className="font-semibold">{primaryColumn.render(row)}</h3>
                                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-[#e5ebe5] pt-3 text-sm">
                                    {details.map((column) => (
                                        <div key={column.label} className="min-w-0">
                                            <dt className="text-xs text-[#52665c]">{column.label}</dt>
                                            <dd className="mt-0.5">{column.render(row)}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </li>
                        ))}
                    </ul>
                    <div className="hidden @5xl:block">
                        <Table aria-labelledby={heading}>
                            <TableHeader className="bg-[#edf4ef]">
                                <TableRow className="border-[#dce2da] hover:bg-[#edf4ef]">
                                    {columns.map(({ label }) => (
                                        <TableHead key={label} scope="col" className="px-3 text-xs font-semibold whitespace-normal text-[#183e37]">
                                            {label}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.data.map((row) => (
                                    <TableRow key={rowKey(row)} className="border-[#e5ebe5] hover:bg-[#fafbf7]">
                                        <th scope="row" className="p-3 text-left align-top font-semibold wrap-anywhere whitespace-normal">
                                            {primaryColumn.render(row)}
                                        </th>
                                        {details.map((column) => (
                                            <TableCell key={column.label} className="p-3 align-top wrap-anywhere whitespace-normal">
                                                {column.render(row)}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            ) : (
                <p className="p-6 text-center text-sm text-[#52665c]">{emptyMessage}</p>
            )}
            {last_page > 1 && (
                <div className="border-t border-[#e5ebe5] px-3 [&_nav]:py-3">
                    <Pagination links={links} />
                </div>
            )}
        </section>
    );
}

export function visitReport(path: string, filters: ReportFilters, page = 1) {
    router.get(path, cleanQuery({ ...filters, page }), {
        preserveScroll: true,
    });
}

export function exportUrl(path: string, filters: ReportFilters): string {
    const params = new URLSearchParams();

    Object.entries(cleanQuery(filters)).forEach(([key, value]) => {
        params.set(key, String(value));
    });

    const query = params.toString();

    return query ? `${path}?${query}` : path;
}

export function cleanQuery(filters: ReportFilters): Record<string, string | number> {
    const query: Record<string, string | number> = {};

    Object.entries(filters).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') {
            return;
        }

        query[key] = value;
    });

    return query;
}

export function formatBlank(value: ReactNode): ReactNode {
    return value === null || value === undefined || value === '' ? '-' : value;
}
