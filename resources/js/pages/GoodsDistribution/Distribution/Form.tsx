import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import goodsDistribution from '@/routes/goodsDistribution';
import { Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Boxes, ClipboardList, Plus, Save, Search, Send, Trash2, UserRound, UserRoundSearch } from 'lucide-react';
import { useState } from 'react';
import { Errors, Field, inputClass, useInventoryContext, useInventoryMutation } from '../Inventory/components';
import { DirectoryLayout } from '../Inventory/DirectoryLayout';
import ItemPicker from '../Inventory/ItemPicker';
import { CooldownNotice, useCooldownContext } from './Cooldown';
import type { CatalogRecord, GoodsRequest, Options, Permissions, Recipient } from './types';

export default function Form({
    request,
    options,
    selectedRecipient,
    filters,
    canRegister,
    permissions,
}: {
    request: GoodsRequest | null;
    options: Options;
    selectedRecipient: Recipient | null;
    filters: Record<string, string>;
    canRegister: boolean;
    permissions: Permissions;
}) {
    const { slug } = useInventoryContext();
    const routes = goodsDistribution.requests;
    const mutation = useInventoryMutation();
    const [recipient, setRecipient] = useState(selectedRecipient);
    const [changingFiler, setChangingFiler] = useState(false);
    const [search, setSearch] = useState('');
    const [candidates, setCandidates] = useState<Recipient[]>([]);
    const [searching, setSearching] = useState(false);
    const [lookupError, setLookupError] = useState('');
    const [program, setProgram] = useState(request?.program_id ?? filters.program_id ?? '');
    const [location, setLocation] = useState(request?.storage_location_id ?? '');
    const [subject, setSubject] = useState(request?.assisted_household_member_id ?? '');
    const cooldown = useCooldownContext({ programId: program, beneficiaryId: recipient?.id, memberId: subject });
    const [notes, setNotes] = useState(request?.notes ?? '');
    const [submissionKey] = useState(() => crypto.randomUUID());
    const [lines, setLines] = useState<{ key: string; item: CatalogRecord | null; quantity: string }[]>(
        request?.lines.map((l) => ({
            key: l.id,
            item: { id: l.item_id, name: l.item_name_snapshot, code: l.item_code_snapshot, base_unit: l.base_unit, is_active: true },
            quantity: l.quantity ?? '',
        })) ?? [{ key: crypto.randomUUID(), item: null, quantity: '' }],
    );
    const draftable = !request || request.status === 'draft';
    const enteredLines = lines.filter((line) => line.item || line.quantity.trim());
    const complete = enteredLines.length > 0 && enteredLines.every((line) => line.item && line.quantity.trim());
    const canEditRecipient = permissions.intake;
    const showSearch = canEditRecipient && (!recipient || changingFiler);
    const panel = 'rounded-lg border border-[#dfe6e1] bg-white';
    const heading = 'flex flex-wrap items-center justify-between gap-2 border-b border-[#e8ede9] px-4 py-3 sm:px-5';
    const registry = async () => {
        setSearching(true);
        setLookupError('');
        try {
            const { data } = await axios.post<{ data: Recipient[] }>(
                routes.api.recipients.url(),
                { search },
                { headers: { 'X-Municipality-Slug': slug } },
            );
            setCandidates(data.data);
        } catch {
            setLookupError('Could not search the registry. Try again.');
        } finally {
            setSearching(false);
        }
    };
    return (
        <DirectoryLayout
            rootHref={routes.index.url({ municipality: slug })}
            title={request?.status === 'draft' ? 'Complete distribution draft' : request ? 'Edit distribution request' : 'New distribution request'}
            actions={
                <Button variant="outline" className="shadow-none" asChild>
                    <Link href={request ? routes.show.url({ municipality: slug, requestId: request.id }) : routes.index.url({ municipality: slug })}>
                        Cancel
                    </Link>
                </Button>
            }
        >
            <Errors errors={{ ...mutation.errors, ...(lookupError ? { lookup: lookupError } : {}) }} />
            <section className={panel}>
                <header className={heading}>
                    <h2 className="flex items-center gap-2 font-semibold">
                        <UserRound className="size-4 text-[#245e4f]" /> Filer and recipient
                    </h2>
                    {canEditRecipient && recipient && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-[#245e4f]"
                            onClick={() => {
                                setChangingFiler(!changingFiler);
                                setLookupError('');
                                setCandidates([]);
                                setSearch('');
                            }}
                            disabled={searching}
                        >
                            <UserRoundSearch /> {changingFiler ? 'Keep current filer' : 'Change filer'}
                        </Button>
                    )}
                </header>
                {showSearch && (
                    <div className="space-y-3 p-4 sm:p-5">
                        <form
                            className="flex flex-wrap gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void registry();
                            }}
                        >
                            <Input
                                aria-label="Search beneficiary registry"
                                placeholder="Name or beneficiary number"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-10 w-full sm:w-80"
                                minLength={2}
                                required
                            />
                            <Button variant="outline" type="submit" disabled={searching}>
                                <Search className="size-4" />
                                {searching ? 'Searching' : 'Search registry'}
                            </Button>
                        </form>
                        {canRegister && (
                            <Link
                                className="inline-flex items-center gap-2 text-sm text-[#245e4f] underline"
                                href={goodsDistribution.recipients.url({ municipality: slug })}
                            >
                                <Plus className="size-4" />
                                Register a person
                            </Link>
                        )}
                        {candidates.map((c) => (
                            <label
                                key={c.id}
                                className="flex cursor-pointer items-start gap-3 border-t border-[#e8ede9] py-3 text-sm [overflow-wrap:anywhere] hover:bg-[#fafcfb]"
                            >
                                <input
                                    type="radio"
                                    name="recipient"
                                    checked={recipient?.id === c.id}
                                    onChange={() => {
                                        setRecipient(c);
                                        setChangingFiler(false);
                                        setSubject('');
                                    }}
                                />
                                <span>
                                    <strong>{c.name}</strong>
                                    <span className="block text-xs text-muted-foreground">
                                        {c.birth_date} · {c.beneficiary_number} · {c.household_code}
                                    </span>
                                </span>
                            </label>
                        ))}
                    </div>
                )}
                {recipient && (
                    <div className="grid items-center gap-4 p-4 text-sm sm:p-5 @min-[680px]/goods:grid-cols-[3fr_2fr]">
                        <div className="min-w-0 space-y-1.5 [overflow-wrap:anywhere]">
                            <p className="text-xs text-[#60716a]">Filer</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <strong className="text-base font-semibold">
                                    {canEditRecipient ? recipient.name : request?.snapshot.filer.name}
                                </strong>
                                <span
                                    className={`rounded px-2 py-1 text-xs font-medium ${recipient.identity_verified ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}
                                >
                                    {recipient.identity_verified ? 'Identity verified' : 'Pending verification'}
                                </span>
                            </div>
                            <p className="text-[#53665d]">
                                Household: {(canEditRecipient ? recipient.household_code : request?.snapshot.household_code) || 'Not recorded'}
                            </p>
                        </div>
                        <Field label="Goods intended for">
                            <select
                                className={inputClass}
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                disabled={!recipient || !canEditRecipient}
                            >
                                <option value="">Filer personally</option>
                                {request?.assisted_household_member_id &&
                                    !recipient?.roster.some((member) => member.id === request.assisted_household_member_id) && (
                                        <option value={request.assisted_household_member_id}>{request.snapshot.subject.name}</option>
                                    )}
                                {recipient?.roster
                                    .filter((m) => m.beneficiary_id !== recipient.id)
                                    .map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                            </select>
                        </Field>
                    </div>
                )}
            </section>
            <CooldownNotice {...cooldown} />
            <form
                className="space-y-5"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (changingFiler) return;
                    const intent = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value || (draftable ? 'submit' : 'save');
                    const result = await mutation.submit(
                        request ? routes.api.update.url({ requestId: request.id }) : routes.api.store.url(),
                        {
                            submission_key: submissionKey,
                            intent,
                            version: request?.version,
                            beneficiary_id: recipient?.id,
                            assisted_household_member_id: subject || null,
                            program_id: program,
                            storage_location_id: location,
                            notes,
                            lines: enteredLines.map((l) => ({ item_id: l.item?.id, quantity: l.quantity.trim() || null })),
                        },
                        request ? 'patch' : 'post',
                    );
                    if (result) router.visit(routes.show.url({ municipality: slug, requestId: result.id }));
                }}
            >
                <section className={panel}>
                    <header className={heading}>
                        <h2 className="flex items-center gap-2 font-semibold">
                            <ClipboardList className="size-4 text-[#245e4f]" /> Request details
                        </h2>
                    </header>
                    <div className="grid gap-4 p-4 sm:p-5 @min-[560px]/goods:grid-cols-2">
                        <Field label="Program">
                            <select
                                required
                                className={inputClass}
                                disabled={!!request}
                                value={program}
                                onChange={(e) => {
                                    setProgram(e.target.value);
                                    setLines([{ key: crypto.randomUUID(), item: null, quantity: '' }]);
                                }}
                            >
                                <option value="">Select program</option>
                                {options.programs.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Storage location">
                            <select required className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)}>
                                <option value="">Select storage</option>
                                {options.locations.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    </div>
                </section>
                <section className={panel}>
                    <header className={heading}>
                        <h2 className="flex items-center gap-2 font-semibold">
                            <Boxes className="size-4 text-[#245e4f]" /> Requested goods
                        </h2>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={!program}
                            onClick={() => setLines([...lines, { key: crypto.randomUUID(), item: null, quantity: '' }])}
                        >
                            <Plus className="size-4" />
                            Add item
                        </Button>
                    </header>
                    <div className="divide-y divide-[#e8ede9] px-4 sm:px-5">
                        {lines.length === 0 && <p className="py-5 text-sm text-[#60716a]">No items added.</p>}
                        {lines.map((line, index) => (
                            <div
                                className="grid grid-cols-[minmax(0,1fr)_44px] items-start gap-3 py-4 @min-[560px]/goods:grid-cols-[minmax(0,1fr)_160px_44px] [&>label:first-child]:col-span-2 @min-[560px]/goods:[&>label:first-child]:col-span-1"
                                key={line.key}
                            >
                                <Field label={`Item ${index + 1}`}>
                                    {program ? (
                                        <ItemPicker
                                            value={line.item}
                                            required={!!line.item || !!line.quantity.trim()}
                                            programId={program}
                                            searchUrl={routes.api.items.url()}
                                            onChange={(item) => setLines(lines.map((l) => (l.key === line.key ? { ...l, item } : l)))}
                                        />
                                    ) : (
                                        <Input disabled placeholder="Select program first" />
                                    )}
                                </Field>
                                <Field label={line.item ? `Quantity (${line.item.base_unit})` : 'Quantity'}>
                                    <Input
                                        required={!!line.item}
                                        inputMode="decimal"
                                        disabled={!program}
                                        className="h-10 shadow-none"
                                        value={line.quantity}
                                        onChange={(e) => setLines(lines.map((l) => (l.key === line.key ? { ...l, quantity: e.target.value } : l)))}
                                    />
                                </Field>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="mt-5 h-10 text-[#60716a] hover:bg-red-50 hover:text-red-700"
                                    title="Remove item"
                                    aria-label="Remove item"
                                    onClick={() => setLines(lines.filter((l) => l.key !== line.key))}
                                >
                                    <Trash2 className="size-4" />
                                </Button>
                            </div>
                        ))}
                    </div>
                    <div className="border-t border-[#e8ede9] p-4 sm:px-5">
                        <Field label="Notes (optional)">
                            <textarea
                                className={`${inputClass} h-24 py-2`}
                                value={notes}
                                maxLength={2000}
                                onChange={(e) => setNotes(e.target.value)}
                            />
                        </Field>
                    </div>
                </section>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end [&_button]:shadow-none">
                    {draftable && (
                        <Button
                            type="submit"
                            name="intent"
                            value="draft"
                            formNoValidate
                            variant="outline"
                            disabled={mutation.busy || changingFiler || !recipient || !program || !location}
                        >
                            <Save className="size-4" />
                            Save as draft
                        </Button>
                    )}
                    <Button
                        type="submit"
                        name="intent"
                        value={draftable ? 'submit' : 'save'}
                        disabled={mutation.busy || changingFiler || !recipient || !program || !location || !complete}
                        className="bg-[#245e4f] text-white shadow-none hover:bg-[#194c3e]"
                    >
                        {draftable ? <Send className="size-4" /> : <Save className="size-4" />}
                        {mutation.busy ? 'Saving' : draftable ? 'Submit for review' : 'Save request'}
                    </Button>
                </div>
            </form>
        </DirectoryLayout>
    );
}
