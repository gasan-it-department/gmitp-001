import DisposalList, {type Listing} from '../Disposal/Listing';
import {PackageMinus} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import goodsDistribution from '@/routes/goodsDistribution';
import { Link, router } from '@inertiajs/react';
import { ArrowLeftRight, Boxes, ClipboardList, Files, Plus, ReceiptText, Timer, Truck } from 'lucide-react';
import type { BulkDispatch } from '../BulkDispatch/types';
import { Filters, programUrl, quantity, ReceiptPrograms, StateBadge, useInventoryContext, withProgram } from './components';
import { DirectoryLayout, DirectoryPagination, DirectoryPanel, DirectoryStatus } from './DirectoryLayout';
import ProgramCooldown from './ProgramCooldown';
import ProgramDocuments, { type DocumentSettings } from './ProgramDocuments';
import ProgramItems from './ProgramItems';
import type { CommonProps, InventoryItem, Movement, Options, PageData, Program, ProgramItemRecord, Receipt } from './types';

type ProgramRecords =
    | { tab: 'disposals'; listing: Listing; canPrepareDisposals: boolean }
    | { tab: 'cooldown' }
    | { tab: 'documents'; documentSettings: DocumentSettings }
    | { tab: 'items'; records: PageData<ProgramItemRecord> }
    | { tab: 'stock'; records: PageData<InventoryItem> }
    | { tab: 'receipts'; records: PageData<Receipt> }
    | { tab: 'movements'; records: PageData<Movement> }
    | { tab: 'dispatches'; records: PageData<BulkDispatch> };

const programTabs = [
    { value: 'stock', label: 'Stock', icon: Boxes },
    { value: 'items', label: 'Items', icon: ClipboardList },
    { value: 'receipts', label: 'Receipts', icon: ReceiptText },
    { value: 'movements', label: 'Movements', icon: ArrowLeftRight },
    { value: 'dispatches', label: 'Bulk dispatches', icon: Truck },
    { value: 'disposals', label: 'Disposals', icon: PackageMinus },
    { value: 'documents', label: 'Documents', icon: Files },
    { value: 'cooldown', label: 'Cooldown', icon: Timer },
] as const;

export type ProgramDetailsProps = Omit<CommonProps, 'program'> & {
    program: Program;
    options: Options;
    canViewDisposals?: boolean;
    canIntakeDistribution?: boolean;
} & ProgramRecords;

const stockColumns = [
    ['balance', 'On hand'],
    ['reserved', 'Reserved'],
    ['available', 'Available'],
    ['with_staff', 'With staff'],
    ['reported_distributed', 'Reported distributed'],
    ['returned', 'Returned'],
] as const;

function ProgramStock({ items, itemUrl }: { items: InventoryItem[]; itemUrl: (id: string) => string }) {
    if (!items.length) return null;

    const rows = items.map((item) => {
        const identity = (
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                    <Link className="font-semibold hover:underline" href={itemUrl(item.id)}>{item.name}</Link>
                    <p className="mt-1 text-xs font-normal text-[#60716a]">{item.code}</p>
                </div>
                <DirectoryStatus active={item.is_active} />
            </div>
        );
        const values = stockColumns.map(([key, label]) => {
            const amount = item[key] ?? (key === 'available' ? item.balance : '0');
            const tone = key !== 'available' ? '' : Number(amount) > 0
                ? 'font-semibold text-[#245e4f]'
                : 'rounded bg-amber-50 px-1.5 py-1 font-semibold text-amber-900';

            return {
                label,
                value: <span className={tone}>{quantity(amount)} {item.base_unit}</span>,
            };
        });
        return { id: item.id, identity, values };
    });

    return (
        <>
            <table aria-label="Stock by item" className="hidden w-full text-right text-sm tabular-nums @min-[960px]/goods:table">
                <thead>
                    <tr>
                        <th scope="col" className="w-[28%] px-5 py-3 text-left">Item</th>
                        {stockColumns.map(([key, label]) => <th key={key} scope="col" className="px-3 py-3 text-[#53665d] last:pr-5">{label}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#e8ede9]">
                    {rows.map(({ id, identity, values }) => (
                        <tr key={id} className="hover:bg-[#fafcfb]">
                            <th scope="row" className="px-5 py-4 text-left">{identity}</th>
                            {values.map(({ label, value }) => (
                                <td key={label} className="px-3 py-4 [overflow-wrap:anywhere] last:pr-5">{value}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
            <ul className="space-y-3 border-y border-[#e8ede9] bg-[#f6f8f7] p-3 text-sm @min-[960px]/goods:hidden">
                {rows.map(({ id, identity, values }) => (
                    <li key={id} className="rounded-lg border border-[#dfe6e1] bg-white p-4">
                        {identity}
                        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-[#e8ede9] pt-3 @min-[480px]/goods:grid-cols-3">
                            {values.map(({ label, value }) => (
                                <div key={label}>
                                    <dt className="mb-1 text-xs text-[#60716a]">{label}</dt>
                                    <dd className="tabular-nums [overflow-wrap:anywhere]">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </li>
                ))}
            </ul>
        </>
    );
}

export default function ProgramDetails(props: ProgramDetailsProps) {
    const { program, tab, filters, options, canManage } = props;
    const { slug } = useInventoryContext();
    const url = programUrl(slug, program.id);
    const itemUrl = (id: string) => withProgram(goodsDistribution.inventory.item.url({ municipality: slug, itemId: id }), program.id);
    const receiptUrl = (id: string) => withProgram(goodsDistribution.inventory.receipts.show.url({ municipality: slug, receiptId: id }), program.id);
    const cell = 'min-w-0 px-5 py-4 [overflow-wrap:anywhere]';
    const row = 'grid grid-cols-2 border-b border-[#e8ede9] last:border-b-0 hover:bg-[#fafcfb] py-2 @min-[800px]/goods:table-row @min-[800px]/goods:py-0';
    return (
        <DirectoryLayout
            title={program.name}
            subtitle={
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#53665d]">
                    <span className="font-mono text-xs [overflow-wrap:anywhere]">{program.code}</span>
                    <DirectoryStatus active={program.is_active} />
                    {program.description && <p className="w-full max-w-3xl [overflow-wrap:anywhere]">{program.description}</p>}
                </div>
            }
            actions={
                <div className="flex flex-wrap gap-2 [&>a]:grow [&>a]:shadow-none">
                    {props.canIntakeDistribution && program.is_active && (
                        <Button variant="outline" asChild>
                            <Link href={`${goodsDistribution.requests.create.url({ municipality: slug })}?program_id=${program.id}`}>
                                <Plus className="size-4" />
                                New distribution
                            </Link>
                        </Button>
                    )}
                    {props.canPrepareBulk && program.is_active && (
                        <Button variant="outline" asChild>
                            <Link href={`${goodsDistribution.bulk.create.url({ municipality: slug })}?program_id=${program.id}`}>
                                <Truck className="size-4" />
                                New bulk dispatch
                            </Link>
                        </Button>
                    )}
                    {canManage && program.is_active && (
                        <Button asChild className="h-9 bg-[#245e4f] text-white shadow-none hover:bg-[#194c3e]">
                            <Link href={programUrl(slug, program.id, 'create')}>
                                <Boxes className="size-4" />
                                Receive stock
                            </Link>
                        </Button>
                    )}
                </div>
            }
        >
            <Tabs value={tab} onValueChange={(value) => router.get(url, { tab: value }, { preserveScroll: true })}>
                <TabsList
                    aria-label="Program sections"
                    className="h-auto w-full flex-wrap justify-start gap-1 border border-[#dfe6e1] bg-white p-1 shadow-none"
                >
                    {programTabs.map(({ value, label, icon: Icon }) => {
                        if (value === 'disposals' && !props.canViewDisposals) return null;
                        if (value === 'dispatches' && !props.canViewBulk) return null;

                        return (
                            <TabsTrigger
                                key={value}
                                value={value}
                                className="h-11 flex-auto basis-30 gap-2 px-2 text-[#475952] hover:bg-[#eff5f2] hover:text-[#194c3e] focus-visible:ring-inset data-[state=active]:bg-[#245e4f] data-[state=active]:text-white data-[state=active]:shadow-none @min-[900px]/goods:h-10"
                            >
                                <Icon aria-hidden="true" />
                                {label}
                            </TabsTrigger>
                        );
                    })}
                </TabsList>
            </Tabs>
            {props.tab === 'disposals' ? (
                <DisposalList listing={props.listing} filters={filters} programId={program.id} prepare={props.canPrepareDisposals} />
            ) : props.tab === 'cooldown' ? (
                <ProgramCooldown
                    key={`${program.cooldown_enabled}-${program.cooldown_duration}-${program.cooldown_scope}-${program.cooldown_unit}`}
                    program={program}
                    canManage={canManage}
                />
            ) : props.tab === 'documents' ? (
                <ProgramDocuments
                    key={props.documentSettings.requirements_fingerprint}
                    programId={program.id}
                    settings={props.documentSettings}
                    canManage={canManage}
                />
            ) : props.tab === 'items' ? (
                <ProgramItems program={program} records={props.records} filters={filters} canManage={canManage} />
            ) : (
                <DirectoryPanel
                    label={tab === 'stock' ? 'Program stock' : tab === 'receipts' ? 'Program receipts' : tab === 'dispatches' ? 'Bulk dispatches' : 'Stock movements'}
                    countLabel={`${props.records.meta.total.toLocaleString()} records`}
                    toolbar={tab === 'dispatches' ? null :
                        <div className="w-full space-y-3">
                            <Filters
                                appearance="directory"
                                key={`${program.id}-${tab}`}
                                filters={{ ...filters, tab }}
                                options={tab === 'stock' ? options : undefined}
                                program={program}
                                period={tab === 'receipts' || tab === 'movements'}
                                stock={tab === 'stock'}
                                url={url}
                            />
                            {tab === 'receipts' && (
                                <nav aria-label="Receipt status" className="flex flex-wrap gap-1 text-xs">
                                    {['', 'draft', 'posted', 'voided'].map((status) => (
                                        <Link
                                            key={status}
                                            aria-current={(filters.status ?? '') === status ? 'page' : undefined}
                                            className={`rounded-md px-3 py-1.5 capitalize ${(filters.status ?? '') === status ? 'bg-[#eaf1ed] font-medium text-[#245e4f]' : 'text-[#75827c] hover:bg-[#f4f7f5]'}`}
                                            href={`${url}?${new URLSearchParams({ ...filters, program_id: program.id, tab, status, page: '1' })}`}
                                        >
                                            {status || 'All receipts'}
                                        </Link>
                                    ))}
                                </nav>
                            )}
                        </div>
                    }
                >
                    <div className="[&_a]:text-[#245e4f] [&_table]:table-fixed [&_th]:font-medium [&_thead]:border-y [&_thead]:border-[#e8ede9] [&_thead]:bg-[#f8faf9] [&_thead]:text-xs [&_thead]:text-[#75827c]">
                        {props.tab === 'stock' && (
                            <ProgramStock items={props.records.data} itemUrl={itemUrl} />
                        )}
                        {props.tab === 'receipts' && (
                            <table className="w-full text-left text-sm">
                                <thead className="hidden border-b bg-muted/40 @min-[800px]/goods:table-header-group">
                                    <tr>
                                        {['Receipt', 'Received', 'Source / Storage', 'Status'].map((label) => (
                                            <th key={label} className={cell}>
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="block @min-[800px]/goods:table-row-group">
                                    {props.records.data.map((receipt) => (
                                        <tr key={receipt.id} className={row}>
                                            <td className={`${cell} min-w-0`}>
                                                <Link className="font-medium text-blue-700 hover:underline" href={receiptUrl(receipt.id)}>
                                                    {receipt.receipt_number}
                                                </Link>
                                                <div className="mt-2">
                                                    <ReceiptPrograms receipt={receipt} />
                                                </div>
                                            </td>
                                            <td className={`${cell} text-right @min-[800px]/goods:text-left`}>{receipt.received_on ?? <span className="rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">Date pending</span>}</td>
                                            <td className={cell}>
                                                {receipt.source_name}
                                                <p className="text-xs text-muted-foreground">{receipt.location_name}</p>
                                            </td>
                                            <td className={`${cell} text-right @min-[800px]/goods:text-left`}>
                                                <StateBadge value={receipt.status} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {props.tab === 'movements' && (
                            <table className="w-full text-left text-sm">
                                <thead className="hidden border-b bg-muted/40 @min-[800px]/goods:table-header-group">
                                    <tr>
                                        {['Date / Item', 'Type / Receipt', 'Reason / Reference', 'Quantity'].map((label) => (
                                            <th key={label} className={`${cell} ${label === 'Quantity' ? 'text-right' : ''}`}>
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="block @min-[800px]/goods:table-row-group">
                                    {props.records.data.map((movement) => (
                                        <tr key={movement.id} className={row}>
                                            <td className={cell}>
                                                {movement.occurred_on}
                                                {movement.item_id && (
                                                    <p className="mt-1">
                                                        <Link className="text-blue-700 hover:underline" href={itemUrl(movement.item_id)}>
                                                            {movement.item_name}
                                                        </Link>
                                                    </p>
                                                )}
                                                <p className="text-xs text-muted-foreground">{movement.batch_reference}</p>
                                            </td>
                                            <td className={cell}>
                                                <span className="capitalize">{movement.type}</span>
                                                <p className="mt-1">
                                                    <Link className="text-blue-700 hover:underline" href={receiptUrl(movement.receipt.id)}>
                                                        {movement.receipt.receipt_number}
                                                    </Link>
                                                </p>
                                                {movement.reversal_id && <StateBadge value="reversed" />}
                                            </td>
                                            <td className={cell}>
                                                {movement.reason ?? '-'}
                                                {props.canViewDistribution && movement.distribution_request_id ? (
                                                    <Link
                                                        className="text-xs text-[#245e4f] underline"
                                                        href={goodsDistribution.requests.show.url({
                                                            municipality: slug,
                                                            requestId: movement.distribution_request_id,
                                                        })}
                                                    >
                                                        {movement.reference}
                                                    </Link>
                                                ) : (
                                                    <p className="text-xs text-muted-foreground">{movement.reference}</p>
                                                )}
                                                {props.canViewBulk && movement.bulk_dispatch_id && <Link className="block text-xs text-[#245e4f] underline" href={goodsDistribution.bulk.show.url({ municipality: slug, dispatchId: movement.bulk_dispatch_id })}>View bulk dispatch</Link>}
                                                <p className="text-xs text-muted-foreground">{movement.actor}</p>
                                            </td>
                                            <td
                                                className={`${cell} text-right font-semibold tabular-nums ${movement.quantity.startsWith('-') ? 'text-red-700' : 'text-emerald-700'}`}
                                            >
                                                {quantity(movement.quantity)} {movement.base_unit}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {props.tab === 'dispatches' && <table className="w-full text-left text-sm">
                            <thead className="hidden border-b bg-muted/40 @min-[800px]/goods:table-header-group"><tr>{['Reference', 'Custodian', 'Destinations', 'Status'].map((label) => <th key={label} className={cell}>{label}</th>)}</tr></thead>
                            <tbody className="block @min-[800px]/goods:table-row-group">{props.records.data.map((dispatch) => <tr key={dispatch.id} className={row}>
                                <td className={cell}><Link href={goodsDistribution.bulk.show.url({ municipality: slug, dispatchId: dispatch.id })} className="font-medium hover:underline">{dispatch.reference}</Link><p className="text-xs text-muted-foreground">{dispatch.created_at.slice(0, 10)}</p></td>
                                <td className={cell}>{dispatch.custodian_name || 'Not assigned'}<p className="text-xs text-muted-foreground">{dispatch.requester_name && `Requested by ${dispatch.requester_name}`}</p></td>
                                <td className={cell}>{dispatch.destination_barangays.join(', ') || 'Not set'}</td><td className={cell}><StateBadge value={dispatch.status} /></td>
                            </tr>)}</tbody>
                        </table>}
                        {!props.records.data.length && (
                            <p className="py-10 text-center text-sm text-muted-foreground">No {tab === 'stock' ? 'stock items' : tab} found.</p>
                        )}
                    </div>
                    <DirectoryPagination records={props.records as PageData<InventoryItem | Receipt | Movement | BulkDispatch>} />
                </DirectoryPanel>
            )}
        </DirectoryLayout>
    );
}
