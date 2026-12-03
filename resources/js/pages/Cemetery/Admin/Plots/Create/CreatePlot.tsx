import Plots from '@/actions/App/External/Api/Controllers/Cemetery/Plots';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BlockLookup, CemeterySiteListItem, CreatePlotForm, PlotTypeValue, SelectOption } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, LandPlot, MapPin, type LucideIcon } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';

interface Props {
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
    blocks: BlockLookup[];
    type_options: SelectOption<PlotTypeValue>[];
}

const fieldClass = 'min-h-11 border-[#cbd8cf] bg-white';

export default function CreatePlot({ municipality, site, blocks, type_options }: Props) {
    const standardPlotTypes = type_options.filter((option) => option.value !== 'apartment_niche');
    const inventoryUrl = cemetery.admin.sites.workspace.page.url(
        { municipality: municipality.slug, cemetery_site_id: site.id },
        { query: { tab: 'plots' } },
    );
    const { data, setData, post, processing, errors } = useForm<CreatePlotForm>({
        block_id: '',
        name: '',
        type: '',
        capacity: 1,
        area_sqm: '',
    });
    const validCapacity = typeof data.capacity === 'number' && Number.isInteger(data.capacity) && data.capacity >= 1 && data.capacity <= 50;
    const canSubmit = !processing && Boolean(data.block_id && data.name.trim() && data.type) && validCapacity;

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!canSubmit) return;

        post(Plots.StorePlotController.url({ cemetery_site_id: site.id }), {
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: 'errors',
        });
    }

    return (
        <AppLayout>
            <Head title="Register New Plot" />
            <div className="cemetery-workspace">
                <div className="mx-auto w-full max-w-4xl space-y-4 sm:space-y-6">
                    <CemeteryWorkspaceHeading
                        area="Site inventory"
                        title="Register New Plot"
                        description={`Register one burial space at ${site.name}.`}
                    >
                        <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                            <Link href={inventoryUrl}>
                                <ArrowLeft aria-hidden="true" />
                                Back to plot inventory
                            </Link>
                        </Button>
                    </CemeteryWorkspaceHeading>

                    <form onSubmit={submit} className="space-y-4 sm:space-y-6">
                        <PlotFormSection icon={MapPin} id="new-plot-location" title="Plot Location">
                            <div className="grid gap-4 @xl:grid-cols-2">
                                <PlotField id="plot-block" label="Section / Block *" error={errors.block_id}>
                                    <Select
                                        value={data.block_id}
                                        onValueChange={(value) => setData('block_id', value)}
                                        disabled={blocks.length === 0}
                                    >
                                        <SelectTrigger id="plot-block" className={fieldClass} aria-invalid={Boolean(errors.block_id)}>
                                            <SelectValue placeholder="Choose a section and block" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {blocks.map((block) => (
                                                <SelectItem key={block.id} value={block.id}>
                                                    {block.section ? `${block.section.name} / ${block.name}` : block.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </PlotField>
                                <PlotField
                                    id="plot-name"
                                    label="Plot Name *"
                                    error={errors.name}
                                    hint="Use the verified plot code as written in the cemetery records."
                                >
                                    <Input
                                        id="plot-name"
                                        className={fieldClass}
                                        placeholder="e.g. A1A"
                                        value={data.name}
                                        onChange={(event) => setData('name', event.target.value.toUpperCase())}
                                        aria-invalid={Boolean(errors.name)}
                                        maxLength={150}
                                        required
                                    />
                                </PlotField>
                            </div>
                            {blocks.length === 0 && (
                                <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                    Add an active section and block in the site inventory before registering a plot.
                                </p>
                            )}
                        </PlotFormSection>

                        <PlotFormSection icon={LandPlot} id="new-plot-details" title="Plot Details">
                            <div className="grid gap-4 @xl:grid-cols-2">
                                <PlotField
                                    id="plot-type"
                                    label="Plot Type *"
                                    error={errors.type}
                                    hint="Use the apartment generator for apartment niches."
                                >
                                    <Select value={data.type} onValueChange={(value) => setData('type', value as PlotTypeValue)}>
                                        <SelectTrigger id="plot-type" className={fieldClass} aria-invalid={Boolean(errors.type)}>
                                            <SelectValue placeholder="Choose a plot type" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {standardPlotTypes.map((type) => (
                                                <SelectItem key={type.value} value={type.value}>
                                                    {type.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </PlotField>
                                <PlotField
                                    id="plot-capacity"
                                    label="Capacity *"
                                    error={errors.capacity}
                                    hint="How many active burials this plot can hold (1 to 50). This does not create additional plots."
                                >
                                    <Input
                                        id="plot-capacity"
                                        className={fieldClass}
                                        type="number"
                                        min={1}
                                        max={50}
                                        value={data.capacity}
                                        onChange={(event) => setData('capacity', event.target.value === '' ? '' : event.target.valueAsNumber)}
                                        onWheel={(event) => event.currentTarget.blur()}
                                        aria-invalid={Boolean(errors.capacity)}
                                        required
                                    />
                                </PlotField>
                                <PlotField id="plot-area" label="Area in square meters (optional)" error={errors.area_sqm}>
                                    <Input
                                        id="plot-area"
                                        className={fieldClass}
                                        type="number"
                                        min={0.01}
                                        max={99999.99}
                                        step={0.01}
                                        placeholder="e.g. 6.50"
                                        value={data.area_sqm}
                                        onChange={(event) => setData('area_sqm', event.target.value === '' ? '' : event.target.valueAsNumber)}
                                        onWheel={(event) => event.currentTarget.blur()}
                                        aria-invalid={Boolean(errors.area_sqm)}
                                    />
                                </PlotField>
                                <div role="status" className="rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm">
                                    <p className="font-semibold">
                                        {validCapacity ? (data.capacity === 1 ? 'Single occupancy' : 'Shared occupancy') : 'Occupancy'}
                                    </p>
                                    <p className="mt-1 text-[#52665c]">
                                        {validCapacity
                                            ? data.capacity === 1
                                                ? 'One active burial in this plot.'
                                                : `Up to ${data.capacity} active burials in the same plot.`
                                            : 'Enter a valid capacity to see the occupancy mode.'}
                                    </p>
                                </div>
                            </div>
                        </PlotFormSection>

                        <footer className="flex flex-col-reverse gap-2 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-4 @md:flex-row @md:justify-end">
                            <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                                <Link href={inventoryUrl}>Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={!canSubmit} className="h-11 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                                {processing ? 'Saving...' : 'Register Plot'}
                            </Button>
                        </footer>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}

function PlotFormSection({ id, title, icon: Icon, children }: { id: string; title: string; icon: LucideIcon; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="min-w-0 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-5">
            <div className="mb-4 flex items-center gap-3 border-b border-[#e3e8e1] pb-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#e8f1ec] text-[#1c5b50]">
                    <Icon size={18} aria-hidden="true" />
                </span>
                <h2 id={id} className="font-semibold">
                    {title}
                </h2>
            </div>
            {children}
        </section>
    );
}

function PlotField({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
    return (
        <div className="min-w-0 space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {error && (
                <p role="alert" className="text-xs text-red-700">
                    {error}
                </p>
            )}
            {hint && <p className="text-xs text-[#52665c]">{hint}</p>}
        </div>
    );
}
