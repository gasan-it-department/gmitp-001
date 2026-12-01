import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { buildApartmentSlotName, tierLabel } from '@/Core/Cemetery/apartmentSlotLabel';
import { AddApartmentNichesForm, CemeterySiteListItem, PlotProfile as PlotProfileType } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { useForm } from '@inertiajs/react';
import { Boxes, Loader2 } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { FormField, profileDialog } from '../Helpers';

type Slots = PlotProfileType['child_niches'];
const numbered = (value: string | null) => value?.match(/^(.+?)(\d+)$/);

function suggest(slots: Slots, floor: number | '', row: number | '', rowPrefix: string) {
    const tier = slots.filter((slot) => slot.level === floor);
    const line = tier.filter((slot) => slot.row === rowPrefix + row);
    const sample = line.length ? line : tier.length ? tier : slots;
    const codes = sample.map((slot) => numbered(slot.position)).filter((code) => code != null);
    const prefix = codes[0]?.[1] ?? 'N';
    const padding = codes.reduce((max, code) => (code[1] === prefix && code[2].startsWith('0') ? Math.max(max, code[2].length) : max), 0);
    const last = line.reduce((max, slot) => Math.max(max, Number(numbered(slot.position)?.[2] ?? 0)), 0);
    return { start_niche: last + 1, niche_prefix: prefix, niche_padding: padding };
}

export function AddNicheSlotsDialog({
    plot,
    municipality,
    site,
}: {
    plot: PlotProfileType;
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
}) {
    const [open, setOpen] = useState(false);
    const slots = plot.child_niches;
    const existingRows = slots.some((slot) => slot.row && slot.row !== 'R1');
    const [addRow, setAddRow] = useState(false);
    const initialRow = numbered(slots[0]?.row ?? null);
    const firstFloor = slots[0]?.level ?? 1;
    const defaults: AddApartmentNichesForm = {
        start_floor: firstFloor,
        floors: 1,
        start_row: Number(initialRow?.[2] ?? 1),
        rows_per_floor: 1,
        ...suggest(slots, firstFloor, Number(initialRow?.[2] ?? 1), initialRow?.[1] ?? 'R'),
        niches_per_row: 1,
        row_prefix: initialRow?.[1] ?? 'R',
        capacity_per_niche: 1,
    };
    const form = useForm<AddApartmentNichesForm>(defaults);
    const changeTarget = (patch: Partial<AddApartmentNichesForm>) => {
        const next = { ...form.data, ...patch };
        form.setData({ ...next, ...suggest(slots, next.start_floor, next.start_row, next.row_prefix) });
    };
    const openForm = () => {
        form.setData(defaults);
        form.clearErrors();
        setAddRow(false);
        setOpen(true);
    };
    const apartmentName = plot.name ?? plot.slot_label;
    const multipleRows =
        plot.child_niches.some((slot) => slot.row && slot.row !== 'R1') || Number(form.data.rows_per_floor) > 1 || Number(form.data.start_row) !== 1;
    const totalSlots =
        typeof form.data.floors === 'number' && typeof form.data.rows_per_floor === 'number' && typeof form.data.niches_per_row === 'number'
            ? form.data.floors * form.data.rows_per_floor * form.data.niches_per_row
            : 0;

    const preview = useMemo(() => {
        if (
            typeof form.data.start_floor !== 'number' ||
            typeof form.data.start_row !== 'number' ||
            typeof form.data.start_niche !== 'number' ||
            typeof form.data.floors !== 'number' ||
            typeof form.data.rows_per_floor !== 'number' ||
            typeof form.data.niches_per_row !== 'number'
        ) {
            return [];
        }

        const slots: string[] = [];
        const visibleRows = Math.min(form.data.rows_per_floor, 2);
        const visibleNiches = Math.min(form.data.niches_per_row, 3);

        for (let row = form.data.start_row; row < form.data.start_row + visibleRows; row++) {
            for (let niche = form.data.start_niche; niche < form.data.start_niche + visibleNiches; niche++) {
                slots.push(
                    buildApartmentSlotName(
                        apartmentName,
                        form.data.start_floor,
                        form.data.row_prefix,
                        row,
                        form.data.niche_prefix,
                        niche,
                        form.data.niche_padding,
                        multipleRows,
                    ),
                );
            }
        }

        return slots;
    }, [apartmentName, form.data, multipleRows]);

    const finalName = useMemo(() => {
        if (
            typeof form.data.start_floor !== 'number' ||
            typeof form.data.start_row !== 'number' ||
            typeof form.data.start_niche !== 'number' ||
            typeof form.data.floors !== 'number' ||
            typeof form.data.rows_per_floor !== 'number' ||
            typeof form.data.niches_per_row !== 'number'
        ) {
            return null;
        }

        return buildApartmentSlotName(
            apartmentName,
            form.data.start_floor + form.data.floors - 1,
            form.data.row_prefix,
            form.data.start_row + form.data.rows_per_floor - 1,
            form.data.niche_prefix,
            form.data.start_niche + form.data.niches_per_row - 1,
            form.data.niche_padding,
            multipleRows,
        );
    }, [apartmentName, form.data, multipleRows]);

    const close = () => {
        if (form.processing) return;
        setOpen(false);
        form.clearErrors();
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.post(`/api/cemetery-sites/${site.id}/plots/${plot.id}/niches`, {
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: true,
            onSuccess: () => setOpen(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? openForm() : close())}>
            <Button type="button" variant="outline" onClick={openForm} className="min-h-11 border-[#dce2da] text-[#1c5b50] hover:bg-[#edf4ef]">
                <Boxes size={14} className="mr-2" />
                Add Niche Slots
            </Button>
            <DialogContent className={profileDialog + ' sm:max-w-2xl'}>
                <form onSubmit={submit} className="space-y-5">
                    <DialogHeader>
                        <DialogTitle>Add Niche Slots</DialogTitle>
                        <DialogDescription>
                            Adding slots under {apartmentName}. Existing niche labels are protected from duplicates.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 md:grid-cols-2">
                        <FormField
                            label={`Starting Tier: ${tierLabel(Number(form.data.start_floor)) || '?'} (level ${form.data.start_floor})`}
                            error={form.errors.start_floor}
                        >
                            <Input
                                type="number"
                                min={1}
                                value={form.data.start_floor}
                                aria-label="Starting tier level"
                                max={500}
                                onChange={(event) => changeTarget({ start_floor: event.target.value === '' ? '' : Number(event.target.value) })}
                            />
                        </FormField>
                        <FormField label="Tiers to Add" error={form.errors.floors}>
                            <Input
                                type="number"
                                min={1}
                                value={form.data.floors}
                                onChange={(event) => form.setData('floors', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                        </FormField>
                        {!existingRows && (
                            <label className="flex items-center gap-2 md:col-span-2">
                                <input
                                    type="checkbox"
                                    checked={addRow}
                                    onChange={(event) => {
                                        setAddRow(event.target.checked);
                                        changeTarget({ start_row: event.target.checked ? 2 : 1, rows_per_floor: 1, row_prefix: 'R' });
                                    }}
                                />{' '}
                                Add another row on this tier
                            </label>
                        )}
                        {(existingRows || addRow) && (
                            <>
                                <FormField label="Starting Row" error={form.errors.start_row}>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={form.data.start_row}
                                        onChange={(event) => changeTarget({ start_row: event.target.value === '' ? '' : Number(event.target.value) })}
                                    />
                                </FormField>
                                <FormField label="Rows Per Tier to Add" error={form.errors.rows_per_floor}>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={form.data.rows_per_floor}
                                        onChange={(event) =>
                                            form.setData('rows_per_floor', event.target.value === '' ? '' : Number(event.target.value))
                                        }
                                    />
                                </FormField>
                            </>
                        )}
                        <FormField label="Starting Niche Number" error={form.errors.start_niche}>
                            <Input
                                type="number"
                                min={1}
                                aria-label="Starting niche number"
                                value={form.data.start_niche}
                                onChange={(event) => form.setData('start_niche', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                        </FormField>
                        <FormField label="Niches Per Row To Add" error={form.errors.niches_per_row}>
                            <Input
                                type="number"
                                min={1}
                                value={form.data.niches_per_row}
                                onChange={(event) => form.setData('niches_per_row', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                        </FormField>
                        <details className="md:col-span-2">
                            <summary className="cursor-pointer text-sm font-medium">Naming options</summary>
                            <div className="mt-3 grid gap-4 md:grid-cols-2">
                                {(existingRows || addRow) && (
                                    <FormField label="Row Prefix" error={form.errors.row_prefix}>
                                        <Input
                                            value={form.data.row_prefix}
                                            onChange={(event) => changeTarget({ row_prefix: event.target.value.toUpperCase() })}
                                        />
                                    </FormField>
                                )}
                                <FormField label="Niche Prefix" error={form.errors.niche_prefix}>
                                    <Input value={form.data.niche_prefix} onChange={(event) => form.setData('niche_prefix', event.target.value)} />
                                </FormField>
                                <FormField label="Niche Padding" error={form.errors.niche_padding}>
                                    <Input
                                        type="number"
                                        min={0}
                                        value={form.data.niche_padding}
                                        onChange={(event) =>
                                            form.setData('niche_padding', event.target.value === '' ? '' : Number(event.target.value))
                                        }
                                    />
                                </FormField>
                            </div>
                        </details>
                        <FormField label="Capacity Per Niche" error={form.errors.capacity_per_niche}>
                            <Input
                                type="number"
                                min={1}
                                value={form.data.capacity_per_niche}
                                onChange={(event) => form.setData('capacity_per_niche', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                        </FormField>
                        <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800">
                            <p className="font-semibold">Total Slots To Add</p>
                            <p className="mt-1 text-2xl font-bold tabular-nums">{totalSlots || 0}</p>
                            <p className="text-xs text-emerald-700">Maximum 500 slots per request.</p>
                        </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Preview</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {preview.length === 0 ? (
                                <span className="text-sm text-slate-500">Enter slot details to preview generated niche labels.</span>
                            ) : (
                                preview.map((name) => (
                                    <span
                                        key={name}
                                        className="rounded-md bg-white px-2.5 py-1 font-mono text-xs text-slate-700 ring-1 ring-slate-200"
                                    >
                                        {name}
                                    </span>
                                ))
                            )}
                            {finalName && preview[preview.length - 1] !== finalName && (
                                <>
                                    <span className="px-1 text-xs text-slate-400">...</span>
                                    <span className="rounded-md bg-white px-2.5 py-1 font-mono text-xs text-slate-700 ring-1 ring-slate-200">
                                        {finalName}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close} disabled={form.processing}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Add Niche Slots
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
