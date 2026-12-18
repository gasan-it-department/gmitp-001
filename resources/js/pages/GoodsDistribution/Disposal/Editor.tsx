import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import routes from '@/routes/goodsDistribution/disposals';
import axios from 'axios';
import { ChevronLeft, ChevronRight, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Field, inputClass, quantity, useInventoryContext } from '../Inventory/components';
import { Choices, panel, primary, type Options, type Summary } from './Listing';

type Batch = {
    stock_receipt_line_id: string;
    item_name_snapshot: string;
    item_code_snapshot: string;
    receipt_reference_snapshot: string;
    batch_reference_snapshot: string | null;
    expires_on: string | null;
    source_name_snapshot: string;
    base_unit: string;
    balance: string | null;
    disposable: string | null;
};
export type Line = Batch & { quantity: string | null; reason: string | null; reason_details: string | null };
export type RecordData = Summary & {
    version: number;
    program_id: string;
    storage_location_id: string;
    lines: Line[];
    external_reference: string | null;
    remarks: string | null;
    return_reason: string | null;
    cancel_reason: string | null;
    responsible_person: string | null;
    disposal_method: string | null;
    disposal_method_details: string | null;
    disposal_notes: string | null;
    approved_at: string | null;
};
export type Save = (command: string, data?: Record<string, unknown>) => Promise<void>;
export function BatchName({ batch: b }: { batch: Batch }) {
    return (
        <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <strong>{b.item_name_snapshot}</strong> <span className="text-xs text-muted-foreground">{b.item_code_snapshot}</span>
            <p className="text-xs text-[#53665d]">
                {b.receipt_reference_snapshot} · {b.batch_reference_snapshot || 'No batch reference'} · {b.source_name_snapshot}
            </p>
            <p className="text-xs text-[#53665d]">{b.expires_on ? 'Expiry: ' + b.expires_on : 'No expiry'}</p>
        </div>
    );
}
function BatchPicker({
    program,
    storage,
    id,
    lines,
    add,
}: {
    program: string;
    storage: string;
    id?: string;
    lines: Line[];
    add: (b: Batch) => void;
}) {
    const { slug } = useInventoryContext();
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [result, setResult] = useState<{ data: Batch[]; next_page_url: string | null } | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        setResult(null);
        setFailed(false);
        const timer = setTimeout(
            () =>
                axios
                    .get(routes.api.batches.url(), {
                        params: { search, page, program_id: program, storage_location_id: storage, disposal_id: id },
                        signal: controller.signal,
                        headers: { 'X-Municipality-Slug': slug },
                    })
                    .then(({ data }) => {
                        if (!Array.isArray(data.data)) throw Error();
                        if (!controller.signal.aborted) setResult(data);
                    })
                    .catch(() => {
                        if (!controller.signal.aborted) setFailed(true);
                    }),
            300,
        );
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [search, page, program, storage, id, slug, retry]);
    return (
        <div className="border-y border-[#dfe6e1] bg-[#f8faf9] p-4">
            <Input
                autoFocus
                maxLength={100}
                aria-label="Search batches"
                placeholder="Item, code, receipt, source or batch"
                value={search}
                onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                }}
            />
            <div className="max-h-80 divide-y overflow-y-auto" aria-live="polite">
                {failed ? (
                    <Button type="button" variant="ghost" onClick={() => setRetry(retry + 1)}>
                        Search failed. Retry
                    </Button>
                ) : !result ? (
                    <p className="py-4">Checking batches…</p>
                ) : !result.data.length ? (
                    <p className="py-4">No matching unreserved batches.</p>
                ) : (
                    result.data.map((b) => (
                        <button
                            key={b.stock_receipt_line_id}
                            type="button"
                            disabled={lines.some((l) => l.stock_receipt_line_id === b.stock_receipt_line_id)}
                            className="flex w-full flex-wrap items-center justify-between gap-2 px-2 py-3 text-left hover:bg-[#eaf1ed] disabled:opacity-50"
                            onClick={() => add(b)}
                        >
                            <BatchName batch={b} />
                            <span>
                                Disposable: {quantity(b.disposable ?? 0)} {b.base_unit}
                            </span>
                        </button>
                    ))
                )}
            </div>
            {(page > 1 || result?.next_page_url) && (
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" aria-label="Previous batches" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        <ChevronLeft />
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        aria-label="More batches"
                        disabled={!result?.next_page_url}
                        onClick={() => setPage(page + 1)}
                    >
                        <ChevronRight />
                    </Button>
                </div>
            )}
        </div>
    );
}

export default function Editor({
    options,
    record: r,
    locked,
    save,
    busy,
}: {
    options: Options;
    record?: RecordData;
    locked?: string;
    save: Save;
    busy: boolean;
}) {
    const [program, setProgram] = useState(r?.program_id ?? locked ?? '');
    const [storage, setStorage] = useState(r?.storage_location_id ?? '');
    const [lines, setLines] = useState<Line[]>(r?.lines ?? []);
    const [picking, setPicking] = useState(false);
    const update = (i: number, change: Partial<Line>) => setLines(lines.map((l, j) => (i === j ? { ...l, ...change } : l)));
    const reducing =
        r?.status === 'returned' &&
        r.lines.some((old) => Number(lines.find((l) => l.stock_receipt_line_id === old.stock_receipt_line_id)?.quantity ?? 0) < Number(old.quantity));
    return (
        <form
            className="space-y-5"
            onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void save(r ? 'update' : 'store', {
                    program_id: program,
                    storage_location_id: storage,
                    external_reference: data.get('external_reference'),
                    remarks: data.get('remarks'),
                    safe: data.has('safe'),
                    lines: lines.map(({ stock_receipt_line_id, quantity, reason, reason_details }) => ({
                        stock_receipt_line_id,
                        quantity,
                        reason,
                        reason_details,
                    })),
                });
            }}
        >
            <section className={panel + ' grid gap-4 p-5 @min-[580px]/goods:grid-cols-2'}>
                <Field label="Program">
                    <select
                        required
                        className={inputClass}
                        disabled={!!locked || !!r || !!lines.length}
                        value={program}
                        onChange={(e) => {
                            setProgram(e.target.value);
                            setPicking(false);
                        }}
                    >
                        <option value="">Select program</option>
                        <Choices items={options.programs} />
                    </select>
                </Field>
                <Field label="Storage location">
                    <select
                        required
                        className={inputClass}
                        disabled={!!r || !!lines.length}
                        value={storage}
                        onChange={(e) => {
                            setStorage(e.target.value);
                            setPicking(false);
                        }}
                    >
                        <option value="">Select storage</option>
                        <Choices items={options.locations} />
                    </select>
                </Field>
                <Field label="External reference (optional)">
                    <Input name="external_reference" maxLength={150} defaultValue={r?.external_reference ?? ''} />
                </Field>
                <Field label="Remarks (optional)">
                    <textarea className={inputClass + ' py-2'} name="remarks" maxLength={2000} defaultValue={r?.remarks ?? ''} />
                </Field>
            </section>
            <section className={panel}>
                <header className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <h2 className="font-semibold">Affected batches ({lines.length})</h2>
                    <Button type="button" variant="outline" disabled={!program || !storage} onClick={() => setPicking(!picking)}>
                        {picking ? (
                            'Close search'
                        ) : (
                            <>
                                <Plus />
                                Add item
                            </>
                        )}
                    </Button>
                </header>
                {picking && (
                    <BatchPicker
                        id={r?.id}
                        program={program}
                        storage={storage}
                        lines={lines}
                        add={(b) => {
                            setLines([...lines, { ...b, quantity: '', reason: '', reason_details: '' }]);
                            setPicking(false);
                        }}
                    />
                )}
                {lines.map((l, i) => {
                    const valid =
                        /^\d{1,12}(\.\d{1,3})?$/.test(l.quantity ?? '') &&
                        Number(l.quantity) > 0 &&
                        Number(l.quantity) <= Number(l.disposable) &&
                        (l.base_unit !== 'piece' || Number.isInteger(Number(l.quantity)));
                    return (
                        <div
                            key={l.stock_receipt_line_id}
                            className="grid items-start gap-4 border-t border-[#e8ede9] p-4 @min-[760px]/goods:grid-cols-[2fr_1fr_1fr_auto]"
                        >
                            <div>
                                <BatchName batch={l} />
                                <p className="mt-2 text-xs">
                                    On hand: {quantity(l.balance ?? 0)} {l.base_unit} · Disposable: {quantity(l.disposable ?? 0)} {l.base_unit}
                                </p>
                                {valid ? (
                                    <p className="mt-1 text-[#245e4f]">
                                        After disposal: {quantity(Math.round((Number(l.balance) - Number(l.quantity)) * 1000) / 1000)} {l.base_unit}
                                    </p>
                                ) : (
                                    l.quantity && <p className="mt-1 text-amber-800">Check quantity and unreserved balance.</p>
                                )}
                            </div>
                            <Field label={'Quantity (' + l.base_unit + ')'}>
                                <Input
                                    required={r?.status === 'returned'}
                                    value={l.quantity ?? ''}
                                    inputMode="decimal"
                                    onChange={(e) => update(i, { quantity: e.target.value })}
                                />
                            </Field>
                            <div className="space-y-2">
                                <Field label="Reason">
                                    <select
                                        required={r?.status === 'returned'}
                                        className={inputClass}
                                        value={l.reason ?? ''}
                                        onChange={(e) => update(i, { reason: e.target.value })}
                                    >
                                        <option value="">Select reason</option>
                                        <Choices items={options.reasons} />
                                    </select>
                                </Field>
                                <Field label={l.reason === 'other' ? 'Explanation' : 'Details (optional)'}>
                                    <Input
                                        maxLength={500}
                                        required={l.reason === 'other' && r?.status === 'returned'}
                                        value={l.reason_details ?? ''}
                                        onChange={(e) => update(i, { reason_details: e.target.value })}
                                    />
                                </Field>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="Remove batch"
                                aria-label="Remove batch"
                                onClick={() => setLines(lines.filter((_, j) => i !== j))}
                            >
                                <Trash2 />
                            </Button>
                        </div>
                    );
                })}
            </section>
            {reducing && (
                <label className="block rounded-md border border-amber-200 bg-amber-50 p-4 text-sm">
                    <input name="safe" type="checkbox" required /> I inspected the quantities being released from hold and confirm they are safe to
                    return to inventory.
                </label>
            )}
            <div className="flex justify-end">
                <Button disabled={busy} className={primary}>
                    <Save />
                    {r?.status === 'returned' ? 'Save corrections' : 'Save draft'}
                </Button>
            </div>
        </form>
    );
}
