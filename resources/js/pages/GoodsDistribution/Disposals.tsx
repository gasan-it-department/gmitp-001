import { Button } from '@/components/ui/button';
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import routes from '@/routes/goodsDistribution/disposals';
import { Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Boxes, ClipboardList, Download, History, Paperclip, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import Editor, { BatchName, type RecordData } from './Disposal/Editor';
import DisposalList, { Choices, Status, panel, primary, title, type Listing, type Options } from './Disposal/Listing';
import { GoodsDialogContent } from './GoodsDialog';
import { DirectoryLayout } from './Inventory/DirectoryLayout';
import { Field, inputClass, quantity, useInventoryContext } from './Inventory/components';

type Changes = {
    status?: string;
    return_reason?: string;
    cancel_reason?: string;
    lines?: { item_name_snapshot: string; quantity: string | null; base_unit: string; reason: string | null }[];
};
type Props = {
    screen: 'unavailable' | 'list' | 'create' | 'edit' | 'show';
    filters: Record<string, string>;
    capabilities: string[];
    listing: Listing;
    options: Options;
    record?: RecordData;
    history: { id: number; description: string; date: string; actor: string; before: Changes; after: Changes }[];
    attachments: { id: number; name: string; created_at: string }[];
};
const labels = {
    submit: 'Submit for approval',
    approve: 'Approve',
    sendBack: 'Return for correction',
    cancel: 'Cancel disposal',
    dispose: 'Mark as disposed',
};
type Command = keyof typeof labels;
const hint = {
    submit: 'Hold these quantities for disposal. They will no longer be available for distribution.',
    approve: 'Approve these batches and quantities. Stock remains on hold until physical disposal.',
    sendBack: 'The disposal will return to preparation. All quantities stay on hold.',
    cancel: 'Cancellation is permanent.',
    dispose: 'This permanently deducts each listed quantity from its original batch.',
};
export default function Disposals({ screen, filters, capabilities, listing, options, record: r, attachments, history }: Props) {
    const { slug: municipality } = useInventoryContext();
    const [tab, setTab] = useState('goods');
    const [command, setCommand] = useState<Command | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const retry = useRef({ payload: '', key: '' });
    const index = routes.index.url({ municipality });
    if (screen === 'unavailable')
        return (
            <DirectoryLayout title="Disposals" rootHref={index}>
                <p role="status">Disposals will be available after the database update.</p>
            </DirectoryLayout>
        );
    const can = (p: string) => capabilities.includes(p);
    const editable = r && ['draft', 'returned'].includes(r.status);
    const held = r && ['pending', 'approved', 'returned'].includes(r.status);
    const args = { municipality, disposalId: r?.id ?? '' };
    const show = (disposalId: string) => routes.show.url({ municipality, disposalId });
    const commands: Command[] = [];
    if (editable && can('prepare')) commands.push('submit');
    if (r?.status === 'pending' && can('approve')) commands.push('approve');
    if (r?.status === 'approved' && can('dispose')) commands.push('dispose');
    if (r && ['pending', 'approved'].includes(r.status) && can('approve')) commands.push('sendBack');
    if ((r?.status === 'draft' && can('prepare')) || (held && can('approve'))) commands.push('cancel');
    async function save(action: string, values: Record<string, unknown> = {}) {
        if (busy) return;
        setBusy(true);
        setError('');
        const api = routes.api;
        const route =
            action === 'store'
                ? filters.program_id
                    ? api.programStore({ programId: filters.program_id })
                    : api.store()
                : api[action as Command | 'attachments' | 'update']({ disposalId: args.disposalId });
        const file = values.file;
        const payload = JSON.stringify([route.url, r?.version, values, file instanceof File ? [file.name, file.size, file.lastModified] : null]);
        if (retry.current.payload !== payload) retry.current = { payload, key: crypto.randomUUID() };
        const data = { ...values, version: r?.version, operation_key: retry.current.key };
        try {
            const result = await axios.request({
                url: route.url,
                method: route.method,
                data: file ? axios.toFormData(data) : data,
                headers: { 'X-Municipality-Slug': municipality, Accept: 'application/json' },
            });
            if (!result.data.id) throw Error();
            setCommand(null);
            router.visit(show(result.data.id), {
                preserveState: action === 'attachments',
                preserveScroll: action === 'attachments',
                onFinish: () => setBusy(false),
            });
        } catch (e) {
            const response = axios.isAxiosError(e) ? e.response?.data : null;
            setError(
                response?.errors
                    ? Object.values(response.errors).flat().join(' ')
                    : 'Could not save the disposal. Check your connection and try again.',
            );
            setBusy(false);
            if (!command) window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }
    const alert = error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
        </p>
    );
    return (
        <DirectoryLayout
            rootHref={index}
            title={screen === 'create' ? 'New disposal' : screen === 'edit' ? 'Edit ' + r?.reference : (r?.reference ?? 'Disposals')}
            actions={
                screen !== 'list' && (
                    <div className="flex flex-wrap gap-2 [&>*]:shadow-none">
                        <Button variant="outline" asChild>
                            <Link href={screen === 'edit' && r ? show(r.id) : index}>{screen === 'show' ? 'All disposals' : 'Cancel'}</Link>
                        </Button>
                        {screen === 'show' && editable && can('prepare') && (
                            <Button variant="outline" asChild>
                                <Link href={routes.edit.url(args)}>
                                    <Pencil />
                                    Edit
                                </Link>
                            </Button>
                        )}
                        {screen === 'show' &&
                            commands.map((c) => (
                                <Button
                                    key={c}
                                    disabled={busy}
                                    variant="outline"
                                    className={c === 'cancel' ? 'text-red-700' : c === 'sendBack' ? '' : primary}
                                    onClick={() => {
                                        setError('');
                                        setCommand(c);
                                    }}
                                >
                                    {labels[c]}
                                </Button>
                            ))}
                    </div>
                )
            }
        >
            {!command && alert}
            {screen === 'list' && <DisposalList listing={listing} options={options} filters={filters} prepare={can('prepare')} />}
            {r?.status === 'returned' && (
                <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    Returned for correction: {r.return_reason}. Quantities remain on hold.
                </p>
            )}
            {(screen === 'create' || screen === 'edit') && (
                <Editor record={r} locked={filters.program_id} options={options} save={save} busy={busy} />
            )}
            {screen === 'show' && r && (
                <>
                    <section className={panel + ' flex flex-wrap items-center justify-between gap-4 p-5'}>
                        <div>
                            <p className="text-xs text-muted-foreground">Program</p>
                            <strong>{r.program_name_snapshot}</strong>
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground">Storage</p>
                            {r.storage_name_snapshot}
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground">External reference</p>
                            {r.external_reference || 'Not recorded'}
                        </div>
                        <Status status={r.status} />
                        {r.cancel_reason && <p className="w-full">Cancellation reason: {r.cancel_reason}</p>}
                        {r.remarks && <p className="w-full whitespace-pre-wrap">{r.remarks}</p>}
                    </section>
                    <Tabs value={tab} onValueChange={setTab}>
                        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 border border-[#dfe6e1] bg-white p-1 @min-[600px]/goods:grid-cols-4">
                            {(
                                [
                                    ['goods', 'Goods', Boxes],
                                    ['details', 'Disposal details', ClipboardList],
                                    ['attachments', 'Attachments', Paperclip],
                                    ['history', 'History', History],
                                ] as const
                            ).map(([value, label, Icon]) => (
                                <TabsTrigger
                                    key={value}
                                    value={value}
                                    className="h-11 whitespace-normal data-[state=active]:bg-[#245e4f] data-[state=active]:text-white data-[state=active]:shadow-none"
                                >
                                    <Icon />
                                    {label}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                    <section className={panel + ' divide-y divide-[#e8ede9]'}>
                        {tab === 'goods' && (
                            <>
                                {!r.lines.length && <p className="p-5">No batches added yet.</p>}
                                {r.lines.map((l) => (
                                    <div key={l.stock_receipt_line_id} className="grid gap-3 p-5 @min-[680px]/goods:grid-cols-[2fr_1fr_1fr]">
                                        <BatchName batch={l} />
                                        <div>
                                            {l.reason ? title(l.reason) : 'Reason not set'}
                                            <p className="text-muted-foreground">{l.reason_details}</p>
                                        </div>
                                        <div className="tabular-nums @min-[680px]/goods:text-right">
                                            <strong>{l.quantity ? quantity(l.quantity) + ' ' + l.base_unit : 'Quantity not set'}</strong>
                                            <p className="text-xs text-muted-foreground">
                                                {held ? 'On hold' : r.status === 'disposed' ? 'Deducted' : 'Not reserved'}
                                            </p>
                                            {(held || editable) && (
                                                <p className="text-xs">
                                                    On hand: {quantity(l.balance ?? 0)} {l.base_unit} · Disposable: {quantity(l.disposable ?? 0)}{' '}
                                                    {l.base_unit}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </>
                        )}
                        {tab === 'details' && (
                            <>
                                {history
                                    .filter((h) => h.before.status !== h.after.status)
                                    .reverse()
                                    .map((h) => (
                                        <p key={h.id} className="p-4">
                                            <strong>{title(h.after.status ?? '')}</strong> · {h.actor || 'Former staff'} ·{' '}
                                            {new Date(h.date).toLocaleString()}
                                        </p>
                                    ))}
                                {r.status === 'disposed' && (
                                    <div className="space-y-2 p-5">
                                        <p>Physical disposal: {r.actual_disposal_on}</p>
                                        <p>Responsible person: {r.responsible_person}</p>
                                        <p>
                                            Method: {title(r.disposal_method ?? '')} {r.disposal_method_details}
                                        </p>
                                        <p>{r.disposal_notes}</p>
                                    </div>
                                )}
                            </>
                        )}
                        {tab === 'attachments' && (
                            <>
                                {r.status !== 'cancelled' && can(r.status === 'disposed' ? 'dispose' : 'prepare') && (
                                    <form
                                        className="flex flex-wrap items-end gap-3 p-5"
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const form = e.currentTarget;
                                            void save('attachments', { file: new FormData(form).get('file') });
                                        }}
                                    >
                                        <Field label="Evidence (PDF, JPEG or PNG, up to 10 MB)">
                                            <Input name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png" />
                                        </Field>
                                        <Button className={primary} disabled={busy}>
                                            <Paperclip />
                                            Attach file
                                        </Button>
                                    </form>
                                )}
                                {!attachments.length && <p className="p-5">No evidence attached.</p>}
                                {attachments.map((f) => (
                                    <a
                                        className="flex items-center gap-2 p-4 text-[#245e4f] hover:underline"
                                        key={f.id}
                                        href={routes.attachment.url({ ...args, mediaId: f.id })}
                                    >
                                        <Download className="size-4 shrink-0" />
                                        {f.name} · {new Date(f.created_at).toLocaleDateString()}
                                    </a>
                                ))}
                            </>
                        )}
                        {tab === 'history' &&
                            history.map((h) => (
                                <article key={h.id} className="space-y-2 p-5">
                                    <strong>{h.description}</strong>
                                    <p className="text-xs text-muted-foreground">
                                        {h.actor || 'Former staff'} · {new Date(h.date).toLocaleString()}
                                    </p>
                                    {h.description === 'Disposal: return' && <p>{h.after.return_reason}</p>}
                                    {h.description === 'Disposal: cancel' && <p>{h.after.cancel_reason}</p>}
                                    <details>
                                        <summary className="cursor-pointer text-[#245e4f]">Change details</summary>
                                        {[h.before, h.after].map((side, i) => (
                                            <div key={i} className="mt-2">
                                                <strong>
                                                    {i ? 'After' : 'Before'}: {side.status || 'Not created'}
                                                </strong>
                                                {side.lines?.map((l, j) => (
                                                    <p key={j}>
                                                        {l.item_name_snapshot} · {l.quantity ?? '—'} {l.base_unit} · {l.reason}
                                                    </p>
                                                ))}
                                            </div>
                                        ))}
                                    </details>
                                </article>
                            ))}
                    </section>
                    <Dialog
                        open={!!command}
                        onOpenChange={(open) => {
                            if (!open && !busy) {
                                setCommand(null);
                                setError('');
                            }
                        }}
                    >
                        {command && (
                            <GoodsDialogContent className="max-h-[90dvh] overflow-y-auto">
                                <DialogHeader>
                                    <DialogTitle>{labels[command]}</DialogTitle>
                                </DialogHeader>
                                <form
                                    className="space-y-4 text-sm"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const form = new FormData(e.currentTarget);
                                        void save(command, {
                                            ...Object.fromEntries(form),
                                            ...(form.has('safe') ? { safe: true } : {}),
                                            ...(form.has('confirmed') ? { confirmed: true } : {}),
                                        });
                                    }}
                                >
                                    <p>{hint[command]}</p>
                                    <ul className="max-h-52 divide-y overflow-auto rounded-md border">
                                        {r.lines.map((l) => (
                                            <li className="p-3 [overflow-wrap:anywhere]" key={l.stock_receipt_line_id}>
                                                <BatchName batch={l} />
                                                <strong>
                                                    {l.quantity ?? '—'} {l.base_unit}
                                                </strong>{' '}
                                                · {l.reason} {l.reason_details}
                                            </li>
                                        ))}
                                    </ul>
                                    {(command === 'cancel' || command === 'sendBack') && (
                                        <Field label="Reason">
                                            <textarea name="reason" required maxLength={1000} className={inputClass + ' h-20 py-2'} />
                                        </Field>
                                    )}
                                    {command === 'cancel' && held && (
                                        <label className="block">
                                            <input required type="checkbox" name="safe" /> I inspected these goods. They are safe to release from
                                            hold. Expired stock stays unavailable.
                                        </label>
                                    )}
                                    {command === 'dispose' && (
                                        <>
                                            <Field label="Actual disposal date">
                                                <Input type="date" required name="actual_disposal_on" />
                                            </Field>
                                            <Field label="Responsible person">
                                                <Input name="responsible_person" required maxLength={150} />
                                            </Field>
                                            <Field label="Method">
                                                <select name="disposal_method" className={inputClass} required defaultValue="">
                                                    <option value="">Select method</option>
                                                    <Choices items={options.methods} />
                                                </select>
                                            </Field>
                                            <Field label="Method details (required for Other)">
                                                <Input name="disposal_method_details" maxLength={500} />
                                            </Field>
                                            <Field label="External reference">
                                                <Input name="external_reference" defaultValue={r.external_reference ?? ''} maxLength={150} />
                                            </Field>
                                            <Field label="Disposal notes">
                                                <textarea name="disposal_notes" maxLength={2000} className={inputClass + ' h-16 py-2'} />
                                            </Field>
                                            <label className="block">
                                                <input type="checkbox" name="confirmed" required /> I confirm physical disposal of all listed
                                                quantities.
                                            </label>
                                        </>
                                    )}
                                    {alert}
                                    <div className="flex flex-wrap justify-end gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={busy}
                                            onClick={() => {
                                                setCommand(null);
                                                setError('');
                                            }}
                                        >
                                            Back
                                        </Button>
                                        <Button disabled={busy} className={command === 'cancel' ? 'bg-red-700 text-white' : primary}>
                                            {labels[command]}
                                        </Button>
                                    </div>
                                </form>
                            </GoodsDialogContent>
                        )}
                    </Dialog>
                </>
            )}
        </DirectoryLayout>
    );
}
