import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { buildApartmentSlotName } from '@/Core/Cemetery/apartmentSlotLabel';
import {
    BulkGeneratePlotsForm,
    CemeteryBlockListItem,
    CemeterySectionListItem,
    CemeterySiteListItem,
    CreateCemeteryBlockForm,
    CreateCemeterySectionForm,
    GenerateApartmentNichesForm,
    PlotTypeValue,
    SelectOption,
    UpdateCemeteryBlockForm,
    UpdateCemeterySectionForm,
} from '@/Core/Types/Cemetery/cemetery';
import { useForm } from '@inertiajs/react';
import { Boxes, Eye, Layers3, Pencil, Plus, Rows3 } from 'lucide-react';
import { FormEvent, ReactNode, useMemo, useState } from 'react';

interface Props {
    site: CemeterySiteListItem;
    layout: CemeterySectionListItem[];
    municipalitySlug: string;
    typeOptions: SelectOption<PlotTypeValue>[];
    onViewPlots: () => void;
}

const layoutActionClass = 'h-auto min-h-11 min-w-0 px-2.5 text-xs whitespace-normal @lg/layout:px-3 @lg/layout:text-sm';

export function LayoutManager({ site, layout, municipalitySlug, typeOptions, onViewPlots }: Props) {
    const active = site.status === 'active';

    return (
        <section className="@container/layout space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-[#dce2da] bg-white p-3 @lg/layout:p-4 @xl/layout:flex-row @xl/layout:items-center @xl/layout:justify-between">
                <div>
                    <h2 className="text-lg font-semibold text-slate-900">Cemetery Layout</h2>
                    <p className="text-sm text-slate-500">Build the site in the same order staff use on paper: Section, Block, then Lots.</p>
                </div>
                {active && <CreateSectionDialog siteId={site.id} municipalitySlug={municipalitySlug} />}
            </div>

            {layout.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <Layers3 className="mx-auto h-10 w-10 text-slate-300" />
                    <h3 className="mt-3 font-semibold text-slate-900">No sections yet</h3>
                    <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                        Start with a Section or Area such as NEW ANNEX, OLD AREA, PHASE 1, or any term the LGU actually uses.
                    </p>
                    {active && (
                        <div className="mt-4">
                            <CreateSectionDialog siteId={site.id} municipalitySlug={municipalitySlug} />
                        </div>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    {layout.map((section) => (
                        <div key={section.id} className="min-w-0 overflow-hidden rounded-xl border border-[#dce2da] bg-white wrap-anywhere">
                            <div className="border-b border-[#e5ebe5] bg-[#edf4ef] p-3 @lg/layout:p-4">
                                <div className="flex flex-col gap-3 @3xl/layout:flex-row @3xl/layout:items-start @3xl/layout:justify-between">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Layers3 aria-hidden="true" className="size-4 shrink-0 text-emerald-700" />
                                            <h3 className="font-semibold text-slate-900">{section.name}</h3>
                                            <StatusPill status={section.status} />
                                        </div>
                                        {section.description && <p className="mt-1 text-sm text-slate-500">{section.description}</p>}
                                    </div>
                                    {active && (
                                        <div
                                            role="group"
                                            aria-label="Section actions"
                                            className="grid auto-cols-fr grid-flow-col gap-2 @lg/layout:flex @lg/layout:flex-wrap"
                                        >
                                            <EditSectionDialog siteId={site.id} section={section} municipalitySlug={municipalitySlug} />
                                            {section.status === 'active' && (
                                                <CreateBlockDialog siteId={site.id} section={section} municipalitySlug={municipalitySlug} />
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="divide-y divide-slate-100">
                                {section.blocks.length === 0 ? (
                                    <div className="p-5 text-sm text-slate-500">
                                        No blocks yet. If the cemetery does not use blocks, create one named GENERAL.
                                    </div>
                                ) : (
                                    section.blocks.map((block) => (
                                        <BlockRow
                                            key={block.id}
                                            site={site}
                                            section={section}
                                            block={block}
                                            municipalitySlug={municipalitySlug}
                                            typeOptions={typeOptions}
                                            active={active && section.status === 'active' && block.status === 'active'}
                                            onViewPlots={onViewPlots}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

function BlockRow({
    site,
    section,
    block,
    municipalitySlug,
    typeOptions,
    active,
    onViewPlots,
}: {
    site: CemeterySiteListItem;
    section: CemeterySectionListItem;
    block: CemeteryBlockListItem;
    municipalitySlug: string;
    typeOptions: SelectOption<PlotTypeValue>[];
    active: boolean;
    onViewPlots: () => void;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-3 p-3 @lg/layout:p-4 @5xl/layout:flex-row @5xl/layout:items-center @5xl/layout:justify-between">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <Rows3 aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
                    <p className="font-medium text-slate-900">{block.name}</p>
                    <StatusPill status={block.status} />
                </div>
                <div aria-label="Plot counts" role="group" className="mt-2 grid grid-cols-2 gap-1.5 text-xs @lg/layout:flex @lg/layout:flex-wrap">
                    <CountPill label="Total" value={block.counts.total} />
                    <CountPill label="Available" value={block.counts.available} tone="emerald" />
                    <CountPill label="Occupied" value={block.counts.occupied} tone="rose" />
                    <CountPill label="Maintenance" value={block.counts.maintenance} tone="amber" />
                </div>
            </div>

            <div
                role="group"
                aria-label="Block actions"
                className={`grid min-w-0 gap-2 ${active ? 'grid-cols-2' : 'grid-cols-1'} @lg/layout:flex @lg/layout:flex-wrap`}
            >
                <Button type="button" variant="outline" className={layoutActionClass} onClick={onViewPlots}>
                    <Eye aria-hidden="true" />
                    View Plots
                </Button>
                {active && (
                    <>
                        <EditBlockDialog siteId={site.id} section={section} block={block} municipalitySlug={municipalitySlug} />
                        <BulkGeneratePlotsDialog
                            siteId={site.id}
                            section={section}
                            block={block}
                            municipalitySlug={municipalitySlug}
                            typeOptions={typeOptions}
                        />
                        <GenerateApartmentNichesDialog siteId={site.id} section={section} block={block} municipalitySlug={municipalitySlug} />
                    </>
                )}
            </div>
        </div>
    );
}

function EditBlockDialog({
    siteId,
    section,
    block,
    municipalitySlug,
}: {
    siteId: string;
    section: CemeterySectionListItem;
    block: CemeteryBlockListItem;
    municipalitySlug: string;
}) {
    const [open, setOpen] = useState(false);
    const { data, setData, patch, processing, errors, reset, clearErrors } = useForm<UpdateCemeteryBlockForm>({
        name: block.name,
    });

    const openDialog = () => {
        setData({ name: block.name });
        clearErrors();
        setOpen(true);
    };

    const close = () => {
        if (processing) return;

        reset();
        clearErrors();
        setOpen(false);
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        patch(`/api/cemetery-sites/${siteId}/sections/${section.id}/blocks/${block.id}`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: close,
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? setOpen(true) : close())}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" className={layoutActionClass} onClick={openDialog}>
                    <Pencil aria-hidden="true" />
                    Edit Block
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Block / Row</DialogTitle>
                    <DialogDescription>Rename the block under {section.name}. Existing plots stay inside this block.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <Field label="Block Name" error={errors.name}>
                        <Input value={data.name} onChange={(event) => setData('name', event.target.value)} placeholder="e.g. GENERAL" />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close} disabled={processing}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={processing} className="bg-emerald-700 hover:bg-emerald-800">
                            {processing ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function EditSectionDialog({ siteId, section, municipalitySlug }: { siteId: string; section: CemeterySectionListItem; municipalitySlug: string }) {
    const [open, setOpen] = useState(false);
    const { data, setData, patch, processing, errors, reset, clearErrors } = useForm<UpdateCemeterySectionForm>({
        name: section.name,
        description: section.description ?? '',
    });

    const openDialog = () => {
        setData({
            name: section.name,
            description: section.description ?? '',
        });
        clearErrors();
        setOpen(true);
    };

    const close = () => {
        if (processing) return;

        reset();
        clearErrors();
        setOpen(false);
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        patch(`/api/cemetery-sites/${siteId}/sections/${section.id}`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: close,
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? setOpen(true) : close())}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" className={layoutActionClass} onClick={openDialog}>
                    <Pencil aria-hidden="true" />
                    Edit Section
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Section / Area</DialogTitle>
                    <DialogDescription>
                        Rename the section or update staff notes. Existing blocks and plots stay under this section.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <Field label="Section Name" error={errors.name}>
                        <Input value={data.name} onChange={(event) => setData('name', event.target.value)} placeholder="e.g. NEW ANNEX" />
                    </Field>
                    <Field label="Description" error={errors.description}>
                        <Textarea
                            value={data.description}
                            onChange={(event) => setData('description', event.target.value)}
                            placeholder="Optional notes for staff"
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close} disabled={processing}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={processing} className="bg-emerald-700 hover:bg-emerald-800">
                            {processing ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function CreateSectionDialog({ siteId, municipalitySlug }: { siteId: string; municipalitySlug: string }) {
    const [open, setOpen] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm<CreateCemeterySectionForm>({
        name: '',
        description: '',
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post(`/api/cemetery-sites/${siteId}/sections`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setOpen(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className="bg-emerald-700 hover:bg-emerald-800">
                    <Plus className="mr-2 h-4 w-4" />
                    Create Section
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create Section / Area</DialogTitle>
                    <DialogDescription>Use the cemetery's own wording, such as NEW ANNEX, OLD AREA, or PHASE 1.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <Field label="Section Name" error={errors.name}>
                        <Input value={data.name} onChange={(event) => setData('name', event.target.value)} placeholder="e.g. NEW ANNEX" />
                    </Field>
                    <Field label="Description" error={errors.description}>
                        <Textarea
                            value={data.description}
                            onChange={(event) => setData('description', event.target.value)}
                            placeholder="Optional notes for staff"
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={processing} className="bg-emerald-700 hover:bg-emerald-800">
                            {processing ? 'Saving...' : 'Save Section'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function CreateBlockDialog({ siteId, section, municipalitySlug }: { siteId: string; section: CemeterySectionListItem; municipalitySlug: string }) {
    const [open, setOpen] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm<CreateCemeteryBlockForm>({
        name: '',
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post(`/api/cemetery-sites/${siteId}/sections/${section.id}/blocks`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setOpen(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className={layoutActionClass}>
                    <Plus aria-hidden="true" />
                    Create Block
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create Block / Row</DialogTitle>
                    <DialogDescription>Adding under {section.name}. Use GENERAL if this cemetery does not use blocks.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <Field label="Block Name" error={errors.name}>
                        <Input value={data.name} onChange={(event) => setData('name', event.target.value)} placeholder="e.g. GENERAL" />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={processing} className="bg-emerald-700 hover:bg-emerald-800">
                            {processing ? 'Saving...' : 'Save Block'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function BulkGeneratePlotsDialog({
    siteId,
    section,
    block,
    municipalitySlug,
    typeOptions,
}: {
    siteId: string;
    section: CemeterySectionListItem;
    block: CemeteryBlockListItem;
    municipalitySlug: string;
    typeOptions: SelectOption<PlotTypeValue>[];
}) {
    const [open, setOpen] = useState(false);
    const standardPlotTypeOptions = useMemo(() => typeOptions.filter((option) => option.value !== 'apartment_niche'), [typeOptions]);
    const { data, setData, post, processing, errors, reset } = useForm<BulkGeneratePlotsForm>({
        label_prefix: 'LOT',
        start_number: '',
        quantity: 10,
        padding: 0,
        type: 'lawn_lot',
        capacity: 1,
        area_sqm: '',
    });

    const preview = useMemo(() => {
        if (!data.label_prefix.trim() || typeof data.quantity !== 'number' || typeof data.start_number !== 'number' || data.quantity < 1) {
            return [];
        }

        const quantity = data.quantity;
        const start = data.start_number;
        const padding = typeof data.padding === 'number' ? data.padding : 0;
        const visible = Math.min(quantity, 5);

        return Array.from({ length: visible }, (_, index) => buildPlotName(data.label_prefix, start + index, padding));
    }, [data.label_prefix, data.padding, data.quantity, data.start_number]);

    const finalName = useMemo(() => {
        if (typeof data.quantity !== 'number' || typeof data.start_number !== 'number' || data.quantity < 1) {
            return null;
        }

        return buildPlotName(data.label_prefix, data.start_number + data.quantity - 1, typeof data.padding === 'number' ? data.padding : 0);
    }, [data.label_prefix, data.padding, data.quantity, data.start_number]);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post(`/api/cemetery-sites/${siteId}/blocks/${block.id}/plots/bulk`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setOpen(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className={`${layoutActionClass} bg-emerald-700 hover:bg-emerald-800`}>
                    <Boxes aria-hidden="true" />
                    Generate Plots
                </Button>
            </DialogTrigger>
            <PlotGeneratorContent
                title="Bulk Generate Plots"
                description={`Creating standard plots in ${section.name} / ${block.name}. Use Generate Apartment Niches for apartment-style inventory.`}
                submitLabel="Generate Plots"
                processing={processing}
                onSubmit={submit}
                onCancel={() => setOpen(false)}
            >
                <div className="grid items-start gap-4 sm:grid-cols-2">
                    <Field label="Label Prefix" error={errors.label_prefix}>
                        <Input value={data.label_prefix} onChange={(event) => setData('label_prefix', event.target.value)} />
                    </Field>
                    <Field label="Start Number" error={errors.start_number}>
                        <Input
                            type="number"
                            value={data.start_number}
                            onChange={(event) => setData('start_number', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    <Field label="Quantity" error={errors.quantity}>
                        <Input
                            type="number"
                            value={data.quantity}
                            onChange={(event) => setData('quantity', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    <Field label="Padding" error={errors.padding}>
                        <Input
                            type="number"
                            value={data.padding}
                            onChange={(event) => setData('padding', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    <Field label="Plot Type" error={errors.type}>
                        <Select value={data.type} onValueChange={(value) => setData('type', value as PlotTypeValue)}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select plot type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    {standardPlotTypeOptions.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                        <span className="block text-xs text-slate-500">Apartment niches have their own generator.</span>
                    </Field>
                    <Field label="Capacity Per Plot" error={errors.capacity}>
                        <Input
                            type="number"
                            value={data.capacity}
                            onChange={(event) => setData('capacity', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                        <span className="block text-xs text-slate-500">Maximum decedents/remains this physical plot can hold.</span>
                    </Field>
                    <Field label="Area Per Plot (sqm)" error={errors.area_sqm}>
                        <Input
                            type="number"
                            step="0.01"
                            placeholder="e.g. 6.00"
                            value={data.area_sqm}
                            onChange={(event) => setData('area_sqm', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                        <span className="block text-xs text-slate-500">Applied to each generated plot. Leave blank if unknown.</span>
                    </Field>
                </div>

                <div className="rounded-lg border border-[#dce2da] bg-white p-4 wrap-anywhere">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Preview</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {preview.length === 0 ? (
                            <span className="text-sm text-slate-500">
                                Enter a label prefix, start number, and quantity to preview generated plot names.
                            </span>
                        ) : (
                            preview.map((name) => (
                                <span key={name} className="rounded-md bg-white px-2.5 py-1 font-mono text-xs text-slate-700 ring-1 ring-slate-200">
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
            </PlotGeneratorContent>
        </Dialog>
    );
}

function GenerateApartmentNichesDialog({
    siteId,
    section,
    block,
    municipalitySlug,
}: {
    siteId: string;
    section: CemeterySectionListItem;
    block: CemeteryBlockListItem;
    municipalitySlug: string;
}) {
    const [open, setOpen] = useState(false);
    const [multiRow, setMultiRow] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm<GenerateApartmentNichesForm>({
        apartment_name: 'APARTMENT A',
        start_floor: 1,
        floors: 4,
        start_row: 1,
        rows_per_floor: 1,
        start_niche: 1,
        niches_per_row: 10,
        row_prefix: 'R',
        niche_prefix: 'N',
        niche_padding: 0,
        capacity_per_niche: 1,
    });

    const totalSlots =
        typeof data.floors === 'number' && typeof data.rows_per_floor === 'number' && typeof data.niches_per_row === 'number'
            ? data.floors * data.rows_per_floor * data.niches_per_row
            : 0;

    const preview = useMemo(() => {
        if (
            !data.apartment_name.trim() ||
            typeof data.floors !== 'number' ||
            typeof data.rows_per_floor !== 'number' ||
            typeof data.niches_per_row !== 'number'
        ) {
            return [];
        }

        const slots: string[] = [];
        const visibleRows = Math.min(data.rows_per_floor, 2);
        const visibleNiches = Math.min(data.niches_per_row, 3);

        for (let row = 1; row <= visibleRows; row++) {
            for (let niche = 1; niche <= visibleNiches; niche++) {
                slots.push(
                    buildApartmentSlotName(
                        data.apartment_name,
                        1,
                        data.row_prefix,
                        row,
                        data.niche_prefix,
                        niche,
                        data.niche_padding,
                        data.rows_per_floor > 1,
                    ),
                );
            }
        }

        return slots;
    }, [data.apartment_name, data.floors, data.niche_padding, data.niche_prefix, data.niches_per_row, data.row_prefix, data.rows_per_floor]);

    const finalName = useMemo(() => {
        if (
            !data.apartment_name.trim() ||
            typeof data.floors !== 'number' ||
            typeof data.rows_per_floor !== 'number' ||
            typeof data.niches_per_row !== 'number'
        ) {
            return null;
        }

        return buildApartmentSlotName(
            data.apartment_name,
            data.floors,
            data.row_prefix,
            data.rows_per_floor,
            data.niche_prefix,
            data.niches_per_row,
            data.niche_padding,
            data.rows_per_floor > 1,
        );
    }, [data.apartment_name, data.floors, data.niche_padding, data.niche_prefix, data.niches_per_row, data.row_prefix, data.rows_per_floor]);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post(`/api/cemetery-sites/${siteId}/blocks/${block.id}/plots/apartment`, {
            headers: { 'X-Municipality-Slug': municipalitySlug },
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setMultiRow(false);
                setOpen(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className={`${layoutActionClass} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>
                    <Boxes aria-hidden="true" />
                    <span>Generate Apartment Niches</span>
                </Button>
            </DialogTrigger>
            <PlotGeneratorContent
                title="Generate Apartment Niches"
                description={`Creating apartment slots in ${section.name} / ${block.name}. Each generated niche becomes an assignable plot slot.`}
                submitLabel="Generate Apartment Niches"
                processing={processing}
                onSubmit={submit}
                onCancel={() => setOpen(false)}
            >
                <div className="grid items-start gap-4 sm:grid-cols-2">
                    <Field label="Apartment Name" error={errors.apartment_name}>
                        <Input value={data.apartment_name} onChange={(event) => setData('apartment_name', event.target.value)} />
                    </Field>
                    <Field label="Layout">
                        <Select
                            value={multiRow ? 'multiple' : 'single'}
                            onValueChange={(value) => {
                                const multiple = value === 'multiple';
                                setMultiRow(multiple);
                                setData({ ...data, rows_per_floor: multiple ? 2 : 1, row_prefix: 'R' });
                            }}
                        >
                            <SelectTrigger aria-label="Apartment layout">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="single">Single wall</SelectItem>
                                <SelectItem value="multiple">Multiple rows per tier</SelectItem>
                            </SelectContent>
                        </Select>
                    </Field>
                    <Field label="Vertical Tiers" error={errors.floors}>
                        <Input
                            type="number"
                            min={1}
                            value={data.floors}
                            onChange={(event) => setData('floors', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    {multiRow && (
                        <Field label="Rows Per Tier" error={errors.rows_per_floor}>
                            <Input
                                type="number"
                                min={1}
                                value={data.rows_per_floor}
                                onChange={(event) => setData('rows_per_floor', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                        </Field>
                    )}
                    <Field label="Niches Across Each Row" error={errors.niches_per_row}>
                        <Input
                            type="number"
                            min={1}
                            value={data.niches_per_row}
                            onChange={(event) => setData('niches_per_row', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    {multiRow && (
                        <Field label="Row Prefix" error={errors.row_prefix}>
                            <Input value={data.row_prefix} onChange={(event) => setData('row_prefix', event.target.value)} />
                        </Field>
                    )}
                    <Field label="Niche Prefix" error={errors.niche_prefix}>
                        <Input value={data.niche_prefix} onChange={(event) => setData('niche_prefix', event.target.value)} />
                    </Field>
                    <Field label="Niche Padding" error={errors.niche_padding}>
                        <Input
                            type="number"
                            min={0}
                            value={data.niche_padding}
                            onChange={(event) => setData('niche_padding', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                    </Field>
                    <Field label="Capacity Per Niche" error={errors.capacity_per_niche}>
                        <Input
                            type="number"
                            min={1}
                            value={data.capacity_per_niche}
                            onChange={(event) => setData('capacity_per_niche', event.target.value === '' ? '' : Number(event.target.value))}
                        />
                        <span className="block text-xs text-slate-500">Maximum decedents/remains each generated niche can hold.</span>
                    </Field>
                    <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800">
                        <p className="font-semibold">Total Slots</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">{totalSlots || 0}</p>
                        <p className="text-xs text-emerald-700">Maximum 500 slots per generation.</p>
                    </div>
                </div>

                <div className="rounded-lg border border-[#dce2da] bg-white p-4 wrap-anywhere">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Preview</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {preview.length === 0 ? (
                            <span className="text-sm text-slate-500">Enter apartment details to preview generated niche labels.</span>
                        ) : (
                            preview.map((name) => (
                                <span key={name} className="rounded-md bg-white px-2.5 py-1 font-mono text-xs text-slate-700 ring-1 ring-slate-200">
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
            </PlotGeneratorContent>
        </Dialog>
    );
}

function PlotGeneratorContent({
    title,
    description,
    submitLabel,
    processing,
    onSubmit,
    onCancel,
    children,
}: {
    title: string;
    description: string;
    submitLabel: string;
    processing: boolean;
    onSubmit: (event: FormEvent) => void;
    onCancel: () => void;
    children: ReactNode;
}) {
    return (
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-xl border-[#dce2da] bg-[#f5f6f1] p-0 sm:max-w-2xl">
            <DialogHeader className="gap-1 border-b border-[#dce2da] bg-[#edf4ef] p-3 pr-11 text-left sm:p-5 sm:pr-12">
                <DialogTitle className="font-serif text-xl leading-tight text-[#183e37]">{title}</DialogTitle>
                <DialogDescription className="text-xs wrap-anywhere text-[#52665c] sm:text-sm">{description}</DialogDescription>
            </DialogHeader>
            <form onSubmit={onSubmit} className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
                <div
                    data-slot="plot-generator-fields"
                    className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5 [&_[role=combobox]]:min-h-11 [&_[role=combobox]]:w-full [&_input]:min-h-11 [&_input]:min-w-0"
                >
                    {children}
                </div>
                <DialogFooter className="flex-row flex-wrap justify-end gap-2 border-t border-[#dce2da] bg-white p-3 sm:px-5">
                    <Button type="button" variant="outline" onClick={onCancel} className="min-h-11">
                        Cancel
                    </Button>
                    <Button type="submit" disabled={processing} className="min-h-11 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                        {processing ? 'Generating...' : submitLabel}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{label}</span>
            {children}
            {error && <span className="block text-xs text-red-600">{error}</span>}
        </label>
    );
}

function CountPill({ label, value, tone = 'slate' }: { label: string; value: number; tone?: 'slate' | 'emerald' | 'rose' | 'amber' }) {
    const classes = {
        slate: 'bg-slate-100 text-slate-700',
        emerald: 'bg-emerald-50 text-emerald-700',
        rose: 'bg-rose-50 text-rose-700',
        amber: 'bg-amber-50 text-amber-700',
    };

    return (
        <span className={`rounded-md px-2 py-1.5 font-medium @lg/layout:rounded-full @lg/layout:py-1 ${classes[tone]}`}>
            {label}: <span className="tabular-nums">{value}</span>
        </span>
    );
}

function StatusPill({ status }: { status: string }) {
    return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">{status}</span>;
}

function buildPlotName(prefix: string, number: number, padding: number): string {
    const labelNumber = padding > 0 ? String(number).padStart(padding, '0') : String(number);

    return `${prefix.trim().toUpperCase()} ${labelNumber}`.trim();
}
