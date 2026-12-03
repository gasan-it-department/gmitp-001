import { DatePicker } from '@/components/Shared/DatePicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
    BlockLookup,
    CemeterySiteListItem,
    CreateSiteIntermentForm,
    PlotListItem,
    PlotTypeValue,
    ReadyDecedentOption,
    SectionLookup,
    SelectOption,
} from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import { cn } from '@/lib/utils';
import cemetery from '@/routes/cemetery';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, Check, Search } from 'lucide-react';
import { type FormEvent, type ReactNode, useMemo, useState } from 'react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';

interface Props {
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
    decedents: ReadyDecedentOption[];
    sections: SectionLookup[];
    section_id: string | null;
    blocks: Pick<BlockLookup, 'id' | 'name'>[];
    available_plots: PlotListItem[];
    target_plot: PlotListItem | null;
    type_options: SelectOption<PlotTypeValue>[];
    preselected_decedent_id: string | null;
}

const isAssignablePlot = (plot: PlotListItem): boolean => plot.occupancy_mode !== 'slotted' && plot.available_capacity > 0;
const panelClass = 'min-w-0 space-y-4 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-5';
const fieldClass = 'min-h-11 border-[#cbd8cf] bg-white';
const labelClass = 'mb-1.5 block text-sm font-medium text-[#183e37]';
const historicalSources = ['Handwritten cemetery register', 'Grave marker checked on-site', 'Other confirmed source'];

function lastHistoricalSource(key: string): string {
    try {
        const remembered = window.sessionStorage.getItem(key);

        return historicalSources.find((source) => source === remembered) ?? '';
    } catch {
        return '';
    }
}

function normalizeSearch(text: string) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Mark}/gu, '')
        .replace(/[,.]/g, ' ');
}

function searchTerms(text: string) {
    return normalizeSearch(text).split(/\s+/).filter(Boolean);
}

function matchesSearch(terms: string[], ...fields: (string | null | undefined)[]) {
    const text = normalizeSearch(fields.join(' '));

    return terms.every((term) => text.includes(term));
}

function plotLocation(plot: PlotListItem) {
    return [plot.block?.section?.name, plot.block?.name].filter(Boolean).join(' / ');
}

export default function CreateSiteInterment({
    municipality,
    site,
    decedents,
    sections,
    section_id: sectionId,
    blocks,
    available_plots,
    target_plot: targetPlot,
    type_options,
    preselected_decedent_id,
}: Props) {
    const [decedentSearch, setDecedentSearch] = useState('');
    const [plotSearch, setPlotSearch] = useState('');
    const [plotType, setPlotType] = useState<string>('all');
    const [plotBlock, setPlotBlock] = useState('all');
    const [loadingPlots, setLoadingPlots] = useState(false);
    const [historicalReference, setHistoricalReference] = useState('');
    const historicalSourceKey = `cemetery:historical-source:${site.id}`;
    const workspaceUrl = `${cemetery.admin.sites.workspace.page.url({ municipality: municipality.slug, cemetery_site_id: site.id })}?tab=interments`;
    const returnUrl = targetPlot ? cemetery.admin.sites.plots.profile.page.url([municipality.slug, site.id, targetPlot.id]) : workspaceUrl;
    const registryUrl = cemetery.admin.decedents.list.page.url({ municipality: municipality.slug });
    const preselectedDecedent = decedents.find((decedent) => decedent.id === preselected_decedent_id);

    const plots = useMemo(() => available_plots.filter(isAssignablePlot), [available_plots]);
    const { data, setData, post, transform, processing, errors, clearErrors } = useForm<CreateSiteIntermentForm>({
        cemetery_site_id: site.id,
        decedent_id: preselectedDecedent?.id ?? '',
        plot_id: targetPlot?.id ?? '',
        historical: false,
        historical_source: '',
        historical_requester: { name: '', relationship: '', contact: '', address: '' },
        interment_date: '',
        type: 'initial',
        notes: '',
        pending_document_reason: '',
        pending_document_reference: '',
        pending_document_confirmed: false,
        requesting_party_name: '',
        requesting_party_contact: '',
        requesting_party_address: '',
        requesting_party_relationship: '',
        requester_is_leaseholder: false,
        leaseholder_consent_confirmed: false,
        leaseholder_consent_method: targetPlot?.active_lease ? '' : 'not_applicable',
        leaseholder_consent_reference: '',
        service_request_notes: '',
        authorization_evidence: null,
    });

    const filteredDecedents = useMemo(() => {
        const terms = searchTerms(decedentSearch);
        if (!terms.length) {
            return decedents;
        }

        return decedents.filter((decedent) =>
            matchesSearch(terms, decedent.display_name, decedent.registry_number, decedent.date_of_death, decedent.date_of_death_label),
        );
    }, [decedentSearch, decedents]);

    const filteredPlots = useMemo(() => {
        const terms = searchTerms(plotSearch);

        return plots.filter(
            (plot) =>
                (plotBlock === 'all' || plot.block?.id === plotBlock) &&
                (plotType === 'all' || plot.type === plotType) &&
                (!terms.length || matchesSearch(terms, plot.slot_label, plot.name, plotLocation(plot))),
        );
    }, [plotSearch, plotType, plotBlock, plots]);
    const selectedDecedent = decedents.find((decedent) => decedent.id === data.decedent_id) ?? null;
    const selectedPlot = targetPlot ?? plots.find((plot) => plot.id === data.plot_id) ?? null;
    const canRecordAnother = targetPlot?.occupancy_mode === 'shared' && targetPlot.available_capacity > 1;
    const needsPendingDocumentAuthorization = selectedDecedent?.pending_documents ?? false;
    const needsLeaseholderConsent = Boolean(selectedPlot?.active_lease && !data.requester_is_leaseholder);
    const pendingDocumentAuthorizationComplete =
        !needsPendingDocumentAuthorization ||
        (data.pending_document_reason.trim() !== '' && data.pending_document_reference.trim() !== '' && data.pending_document_confirmed);
    const requesterComplete = data.requesting_party_name.trim() !== '' && data.requesting_party_relationship.trim() !== '';
    const leaseholderConsentComplete =
        !needsLeaseholderConsent ||
        (data.leaseholder_consent_confirmed &&
            data.leaseholder_consent_method !== '' &&
            data.leaseholder_consent_method !== 'not_applicable' &&
            data.leaseholder_consent_reference.trim() !== '');
    const canConfirm =
        !processing &&
        !loadingPlots &&
        selectedDecedent !== null &&
        selectedPlot !== null &&
        (data.historical
            ? Boolean(data.historical_source)
            : Boolean(data.interment_date) && requesterComplete && pendingDocumentAuthorizationComplete && leaseholderConsentComplete);

    const updateIntermentDate = (value: string) => {
        setData({
            ...data,
            interment_date: value,
        });
    };

    const selectDecedent = (decedent: ReadyDecedentOption) => {
        setData({
            ...data,
            decedent_id: decedent.id,
            pending_document_reason: '',
            pending_document_reference: '',
            pending_document_confirmed: false,
        });
    };

    const selectPlot = (plot: PlotListItem | null) => {
        if ((plot?.id ?? '') === data.plot_id) return;

        setData((current) => ({
            ...current,
            plot_id: plot?.id ?? '',
            requester_is_leaseholder: false,
            leaseholder_consent_confirmed: false,
            leaseholder_consent_method: plot?.active_lease ? '' : 'not_applicable',
            leaseholder_consent_reference: '',
            authorization_evidence: null,
        }));
        clearErrors(
            'plot_id',
            'requester_is_leaseholder',
            'leaseholder_consent_confirmed',
            'leaseholder_consent_method',
            'leaseholder_consent_reference',
            'authorization_evidence',
        );
    };

    const changeSection = (nextSection: string) => {
        if (nextSection === sectionId || loadingPlots) return;

        selectPlot(null);
        setPlotBlock('all');
        setPlotType('all');
        setPlotSearch('');

        router.get(
            cemetery.admin.sites.interments.create.page.url([municipality.slug, site.id]),
            { section_id: nextSection, ...(preselected_decedent_id && { decedent_id: preselected_decedent_id }) },
            {
                only: ['section_id', 'blocks', 'available_plots'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoadingPlots(true),
                onFinish: () => setLoadingPlots(false),
            },
        );
    };

    const changeBlock = (nextBlock: string) => {
        setPlotBlock(nextBlock);
        if (nextBlock !== 'all' && selectedPlot?.block?.id !== nextBlock) selectPlot(null);
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!canConfirm) return;

        const recordAnother = canRecordAnother && (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'another';
        transform((values) => ({
            ...values,
            ...(targetPlot && { record_another: recordAnother }),
            historical_source: values.historical ? [values.historical_source, historicalReference.trim()].filter(Boolean).join(' - ') : '',
        }));
        post('/api/interments/store', {
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveState: 'errors',
            onSuccess: () => {
                if (!data.historical) return;

                try {
                    window.sessionStorage.setItem(historicalSourceKey, data.historical_source);
                } catch {
                    // The burial is already saved; remembering the source is optional.
                }
            },
        });
    };

    return (
        <AppLayout>
            <Head title={`Record Interment - ${site.name}`} />

            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <CemeteryWorkspaceHeading
                    area="Interments"
                    title="Record Interment"
                    description={`Assign a decedent to a plot or niche at ${site.name}.`}
                >
                    <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                        <Link href={returnUrl}>
                            <ArrowLeft aria-hidden="true" />
                            {targetPlot ? 'Back to plot' : 'Back to interments'}
                        </Link>
                    </Button>
                </CemeteryWorkspaceHeading>

                <form onSubmit={submit} className="space-y-4 sm:space-y-6">
                    <div className="grid gap-4 @3xl:grid-cols-2">
                        <section aria-labelledby="interment-decedents" className={panelClass}>
                            <StepHeading
                                id="interment-decedents"
                                step={1}
                                title="Choose a decedent"
                                description="Only verified records eligible for an interment appear here."
                            />

                            <SearchField
                                id="interment-decedent-search"
                                label="Search decedents"
                                placeholder="Name, registry number, or death date"
                                value={decedentSearch}
                                onChange={setDecedentSearch}
                            />
                            {preselected_decedent_id && !preselectedDecedent && (
                                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                    The requested decedent isn't eligible for assignment. Check their status in the registry or choose another record.
                                </p>
                            )}

                            {filteredDecedents.length > 0 ? (
                                <>
                                    <p role="status" className="text-xs text-[#52665c]">
                                        {filteredDecedents.length} matching {filteredDecedents.length === 1 ? 'record' : 'records'}
                                    </p>
                                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1 @3xl:max-h-96">
                                        {filteredDecedents.map((decedent) => (
                                            <PickerOption
                                                key={decedent.id}
                                                selected={data.decedent_id === decedent.id}
                                                onClick={() => selectDecedent(decedent)}
                                            >
                                                <div className="flex flex-wrap items-start justify-between gap-2">
                                                    <p className="text-sm font-semibold">{decedent.display_name}</p>
                                                    <span
                                                        className={cn(
                                                            'rounded-full px-2 py-0.5 text-xs font-semibold',
                                                            decedent.document_complete ? 'bg-[#e8f1ec] text-[#1c5b50]' : 'bg-amber-50 text-amber-900',
                                                        )}
                                                    >
                                                        {decedent.readiness_status_label}
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-xs text-[#52665c]">
                                                    {decedent.vital_record_label} / Died {decedent.date_of_death_label ?? 'Date unknown'}
                                                </p>
                                                <p className="mt-1 text-xs text-[#52665c]">Registry: {decedent.registry_number ?? 'Not recorded'}</p>
                                                {decedent.pending_documents && decedent.missing_documents.length > 0 && (
                                                    <p className="mt-2 text-xs text-amber-900">
                                                        Missing: {decedent.missing_documents.map((document) => document.label).join(', ')}
                                                    </p>
                                                )}
                                            </PickerOption>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <EmptyState title={decedents.length ? 'No matching decedents' : 'No eligible decedents'}>
                                    Try a shorter search, or check the record's verification and burial status in the{' '}
                                    <Link href={registryUrl} className="font-semibold text-[#1c5b50] underline underline-offset-2">
                                        decedent registry
                                    </Link>
                                    .
                                </EmptyState>
                            )}
                            {errors.decedent_id && <p className="mt-2 text-xs text-red-600">{errors.decedent_id}</p>}
                        </section>

                        <section aria-labelledby="interment-plots" className={panelClass}>
                            <StepHeading
                                id="interment-plots"
                                step={2}
                                title={targetPlot ? 'Selected plot or niche' : 'Choose a plot or niche'}
                                description={
                                    targetPlot
                                        ? 'This entry will be recorded against the plot you opened.'
                                        : 'Choose a section to see plots and niches with room for an interment.'
                                }
                            />

                            {!targetPlot && sections.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    <div className="min-w-0 flex-[1_1_10rem]">
                                        <label htmlFor="interment-plot-section" className={labelClass}>
                                            Section
                                        </label>
                                        <Select value={sectionId ?? ''} onValueChange={changeSection} disabled={loadingPlots || processing}>
                                            <SelectTrigger id="interment-plot-section" className={fieldClass}>
                                                <SelectValue placeholder="Choose a section" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {sections.map((section) => (
                                                    <SelectItem key={section.id} value={section.id}>
                                                        {section.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    {!loadingPlots && blocks.length > 1 && (
                                        <div className="min-w-0 flex-[1_1_10rem]">
                                            <label htmlFor="interment-plot-block" className={labelClass}>
                                                Block
                                            </label>
                                            <Select value={plotBlock} onValueChange={changeBlock} disabled={processing}>
                                                <SelectTrigger id="interment-plot-block" className={fieldClass}>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All blocks</SelectItem>
                                                    {blocks.map((block) => (
                                                        <SelectItem key={block.id} value={block.id}>
                                                            {block.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    )}
                                </div>
                            )}

                            {!targetPlot && sectionId && !loadingPlots && (
                                <div className="flex flex-wrap items-end gap-2">
                                    <div className="min-w-0 flex-[2_1_13rem]">
                                        <SearchField
                                            id="interment-plot-search"
                                            label="Search plots"
                                            placeholder="Lot or niche in this section"
                                            value={plotSearch}
                                            onChange={setPlotSearch}
                                        />
                                    </div>
                                    <div className="min-w-0 flex-[1_1_8rem]">
                                        <label htmlFor="interment-plot-type" className={labelClass}>
                                            Plot type
                                        </label>
                                        <Select value={plotType} onValueChange={setPlotType}>
                                            <SelectTrigger id="interment-plot-type" className={fieldClass}>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">All types</SelectItem>
                                                {type_options.map((option) => (
                                                    <SelectItem key={option.value} value={option.value}>
                                                        {option.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}

                            {targetPlot ? (
                                <div className="rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm wrap-anywhere">
                                    <p className="font-semibold">{targetPlot.slot_label}</p>
                                    <p className="mt-1 text-[#52665c]">{plotLocation(targetPlot) || 'No section or block recorded'}</p>
                                    <p className="mt-1 text-xs text-[#52665c]">
                                        {targetPlot.type_label} / Occupancy: {targetPlot.occupancy_label}
                                    </p>
                                </div>
                            ) : loadingPlots ? (
                                <p role="status" className="text-sm text-[#52665c]">
                                    Loading available plots...
                                </p>
                            ) : sections.length === 0 ? (
                                <EmptyState title="No sections configured">Add a section in the site inventory before assigning a plot.</EmptyState>
                            ) : !sectionId ? (
                                <EmptyState title="Choose a section to start">
                                    The list will show only available plots and niches in that section.
                                </EmptyState>
                            ) : filteredPlots.length > 0 ? (
                                <>
                                    <p role="status" className="text-xs text-[#52665c]">
                                        {filteredPlots.length} matching {filteredPlots.length === 1 ? 'plot or niche' : 'plots and niches'}
                                    </p>
                                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1 @3xl:max-h-96">
                                        {filteredPlots.map((plot) => (
                                            <PickerOption key={plot.id} selected={data.plot_id === plot.id} onClick={() => selectPlot(plot)}>
                                                <div className="flex flex-wrap items-start justify-between gap-2">
                                                    <p className="text-sm font-semibold">{plot.slot_label}</p>
                                                    <span className="rounded-full bg-[#e8f1ec] px-2 py-0.5 text-xs font-semibold text-[#1c5b50]">
                                                        {plot.status_label}
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-xs text-[#52665c]">{plotLocation(plot) || 'No section or block recorded'}</p>
                                                {(plot.row || plot.level !== null) && (
                                                    <p className="mt-1 text-xs text-[#52665c]">
                                                        {[plot.row && `Row ${plot.row}`, plot.level !== null && `Level ${plot.level}`]
                                                            .filter(Boolean)
                                                            .join(' / ')}
                                                    </p>
                                                )}
                                                <p className="mt-1 text-xs text-[#52665c]">
                                                    {plot.type_label} / Occupancy: {plot.occupancy_label}
                                                </p>
                                                {plot.active_lease && (
                                                    <p className="mt-1 text-xs text-[#1c5b50]">
                                                        Active leaseholder: {plot.active_lease.leaseholder_name}
                                                    </p>
                                                )}
                                            </PickerOption>
                                        ))}
                                    </div>
                                </>
                            ) : plots.length ? (
                                <EmptyState title="No matching plots">Try a different search or change the filters for this section.</EmptyState>
                            ) : (
                                <EmptyState title="No plots with available space in this section">
                                    Choose another section or check the site inventory.
                                </EmptyState>
                            )}
                            {errors.plot_id && <p className="mt-2 text-xs text-red-600">{errors.plot_id}</p>}
                        </section>
                    </div>

                    <section aria-labelledby="interment-details" className={panelClass}>
                        <StepHeading
                            id="interment-details"
                            step={3}
                            title="Interment details"
                            description="Record the burial date and the relevant source or authorization."
                        />
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm">
                            <input
                                id="interment-historical"
                                type="checkbox"
                                className="mt-0.5 size-4 shrink-0 accent-[#1c5b50]"
                                checked={data.historical}
                                onChange={(event) => {
                                    const historical = event.target.checked;
                                    setData((current) => ({
                                        ...current,
                                        historical,
                                        historical_source:
                                            historical && !current.historical_source
                                                ? lastHistoricalSource(historicalSourceKey)
                                                : current.historical_source,
                                    }));
                                }}
                            />
                            <span>
                                <span className="block font-semibold">Record an existing burial</span>
                                <span className="mt-1 block text-xs text-[#52665c]">
                                    Use this for historical records. Leave the burial date blank if it is unknown.
                                </span>
                            </span>
                        </label>
                        {data.historical && (
                            <div className="grid gap-4 @xl:grid-cols-2">
                                <div className="min-w-0">
                                    <label htmlFor="interment-historical-source" className={labelClass}>
                                        Historical source *
                                    </label>
                                    <Select value={data.historical_source} onValueChange={(value) => setData('historical_source', value)}>
                                        <SelectTrigger
                                            id="interment-historical-source"
                                            className={fieldClass}
                                            aria-invalid={Boolean(errors.historical_source)}
                                        >
                                            <SelectValue placeholder="Choose a source" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {historicalSources.map((source) => (
                                                <SelectItem key={source} value={source}>
                                                    {source}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {errors.historical_source && <p className="mt-1 text-xs text-red-600">{errors.historical_source}</p>}
                                    <p className="mt-1 text-xs text-[#52665c]">
                                        This tab remembers the last source used for this cemetery. Change it when the source differs.
                                    </p>
                                </div>
                                <div className="min-w-0">
                                    <label htmlFor="interment-historical-reference" className={labelClass}>
                                        Source reference (optional)
                                    </label>
                                    <Input
                                        id="interment-historical-reference"
                                        maxLength={255}
                                        className={fieldClass}
                                        placeholder="Section A, page 12"
                                        value={historicalReference}
                                        onChange={(event) => setHistoricalReference(event.target.value)}
                                    />
                                </div>
                            </div>
                        )}
                        <div className="grid gap-4 @xl:grid-cols-2">
                            <DatePicker
                                label={data.historical ? 'Interment Date (if known)' : 'Interment Date *'}
                                disableFuture
                                value={data.interment_date}
                                onChange={updateIntermentDate}
                                error={errors.interment_date}
                            />

                            <div className="rounded-lg border border-[#dce2da] bg-[#f5f6f1] p-3">
                                <p className="text-sm font-semibold">Initial interment</p>
                                <p className="mt-1 text-xs text-[#52665c]">Use Move Interment to transfer an existing interment to another plot.</p>
                            </div>

                            <div className="@xl:col-span-2">
                                <label htmlFor="interment-notes" className={labelClass}>
                                    Notes
                                </label>
                                <Textarea
                                    id="interment-notes"
                                    rows={3}
                                    value={data.notes}
                                    onChange={(event) => setData('notes', event.target.value)}
                                    placeholder="Optional operational notes."
                                    className={fieldClass}
                                />
                                {errors.notes && <p className="mt-1 text-xs text-red-600">{errors.notes}</p>}
                            </div>
                        </div>

                        {data.historical && (
                            <fieldset className="grid min-w-0 gap-3 rounded-lg border border-[#dce2da] bg-[#f5f6f1] p-3 sm:p-4 @xl:grid-cols-2">
                                <legend className="px-1 text-sm font-semibold">Historical requester (optional)</legend>
                                <p className="text-sm text-[#52665c] @xl:col-span-2">
                                    Record only what was documented. A name alone is enough and is not proof of consent.
                                </p>
                                {(['name', 'relationship', 'contact', 'address'] as const).map((key) => (
                                    <div key={key}>
                                        <label htmlFor={`interment-historical-${key}`} className={cn(labelClass, 'capitalize')}>
                                            {key}
                                        </label>
                                        <Input
                                            id={`interment-historical-${key}`}
                                            className={fieldClass}
                                            value={data.historical_requester[key]}
                                            maxLength={{ name: 255, relationship: 100, contact: 100, address: 500 }[key]}
                                            onChange={(event) =>
                                                setData('historical_requester', { ...data.historical_requester, [key]: event.target.value })
                                            }
                                        />
                                    </div>
                                ))}
                            </fieldset>
                        )}
                        {!data.historical && (
                            <div className="rounded-lg border border-[#dce2da] bg-[#f5f6f1] p-3 sm:p-4">
                                <div className="flex flex-col gap-1 border-b border-[#dce2da] pb-3">
                                    <h3 className="text-sm font-semibold">Requesting Party / Authorization</h3>
                                    <p className="text-sm text-[#52665c]">
                                        Record who requested this cemetery action. This is separate from the plot leaseholder record.
                                    </p>
                                </div>

                                {selectedPlot?.active_lease ? (
                                    <div className="mt-4 rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm wrap-anywhere">
                                        <p className="text-xs font-semibold tracking-wide uppercase">Active Leaseholder</p>
                                        <p className="mt-1 font-medium">{selectedPlot.active_lease.leaseholder_name}</p>
                                        <p className="mt-1 text-xs text-[#52665c]">
                                            {selectedPlot.active_lease.leaseholder_contact ?? 'No contact recorded'}
                                            {selectedPlot.active_lease.leaseholder_relationship
                                                ? ` / ${selectedPlot.active_lease.leaseholder_relationship}`
                                                : ''}
                                        </p>
                                    </div>
                                ) : (
                                    selectedPlot && (
                                        <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-3 text-sm text-amber-900">
                                            No active plot lease is recorded yet. The requester will be saved as the action contact; leaseholder
                                            details can be added later from the Plot Profile.
                                        </div>
                                    )
                                )}

                                <div className="mt-4 grid gap-4 @xl:grid-cols-2">
                                    <div>
                                        <label htmlFor="interment-requester-name" className={labelClass}>
                                            Requesting Party Name *
                                        </label>
                                        <Input
                                            id="interment-requester-name"
                                            className={fieldClass}
                                            value={data.requesting_party_name}
                                            onChange={(event) => setData('requesting_party_name', event.target.value)}
                                            placeholder="e.g. JUAN DELA CRUZ"
                                            required
                                        />
                                        {errors.requesting_party_name && <p className="mt-1 text-xs text-red-600">{errors.requesting_party_name}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="interment-requester-relationship" className={labelClass}>
                                            Relationship / Role *
                                        </label>
                                        <Input
                                            id="interment-requester-relationship"
                                            className={fieldClass}
                                            value={data.requesting_party_relationship}
                                            onChange={(event) => setData('requesting_party_relationship', event.target.value)}
                                            placeholder="e.g. SPOUSE, CHILD, AUTHORIZED REPRESENTATIVE"
                                            required
                                        />
                                        {errors.requesting_party_relationship && (
                                            <p className="mt-1 text-xs text-red-600">{errors.requesting_party_relationship}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label htmlFor="interment-requester-contact" className={labelClass}>
                                            Contact Number
                                        </label>
                                        <Input
                                            id="interment-requester-contact"
                                            className={fieldClass}
                                            value={data.requesting_party_contact}
                                            onChange={(event) => setData('requesting_party_contact', event.target.value)}
                                            placeholder="Optional"
                                        />
                                        {errors.requesting_party_contact && (
                                            <p className="mt-1 text-xs text-red-600">{errors.requesting_party_contact}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label htmlFor="interment-requester-address" className={labelClass}>
                                            Address
                                        </label>
                                        <Input
                                            id="interment-requester-address"
                                            className={fieldClass}
                                            value={data.requesting_party_address}
                                            onChange={(event) => setData('requesting_party_address', event.target.value)}
                                            placeholder="Optional"
                                        />
                                        {errors.requesting_party_address && (
                                            <p className="mt-1 text-xs text-red-600">{errors.requesting_party_address}</p>
                                        )}
                                    </div>
                                </div>

                                {selectedPlot?.active_lease && (
                                    <div className="mt-4 space-y-4">
                                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#dce2da] bg-white p-3 text-sm">
                                            <input
                                                type="checkbox"
                                                checked={data.requester_is_leaseholder}
                                                onChange={(event) =>
                                                    setData({
                                                        ...data,
                                                        requester_is_leaseholder: event.target.checked,
                                                        leaseholder_consent_confirmed: event.target.checked,
                                                        leaseholder_consent_method: event.target.checked ? 'leaseholder_present' : '',
                                                        leaseholder_consent_reference: '',
                                                    })
                                                }
                                                className="mt-0.5 size-4 shrink-0 accent-[#1c5b50]"
                                            />
                                            <span>The requesting party is the active leaseholder shown above.</span>
                                        </label>
                                        {errors.requester_is_leaseholder && <p className="text-xs text-red-600">{errors.requester_is_leaseholder}</p>}

                                        {needsLeaseholderConsent && (
                                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                                                <h4 className="text-sm font-semibold text-amber-950">Leaseholder Authorization Required</h4>
                                                <p className="mt-1 text-sm text-amber-800">
                                                    The requester is different from the active leaseholder, so record how the leaseholder consent was
                                                    confirmed.
                                                </p>
                                                <div className="mt-4 grid gap-4 @xl:grid-cols-2">
                                                    <div>
                                                        <label htmlFor="interment-consent-method" className={labelClass}>
                                                            Consent Method *
                                                        </label>
                                                        <Select
                                                            value={data.leaseholder_consent_method}
                                                            onValueChange={(value) =>
                                                                setData(
                                                                    'leaseholder_consent_method',
                                                                    value as CreateSiteIntermentForm['leaseholder_consent_method'],
                                                                )
                                                            }
                                                        >
                                                            <SelectTrigger id="interment-consent-method" className={fieldClass}>
                                                                <SelectValue placeholder="Select consent method" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="leaseholder_present">Leaseholder Present</SelectItem>
                                                                <SelectItem value="verbal_authorization">Verbal Authorization</SelectItem>
                                                                <SelectItem value="written_authorization">Written Authorization</SelectItem>
                                                                <SelectItem value="family_attestation">Family Attestation</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                        {errors.leaseholder_consent_method && (
                                                            <p className="mt-1 text-xs text-red-600">{errors.leaseholder_consent_method}</p>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <label htmlFor="interment-consent-reference" className={labelClass}>
                                                            Consent Reference *
                                                        </label>
                                                        <Input
                                                            id="interment-consent-reference"
                                                            className={fieldClass}
                                                            value={data.leaseholder_consent_reference}
                                                            onChange={(event) => setData('leaseholder_consent_reference', event.target.value)}
                                                            placeholder="e.g. SIGNED LETTER, CALL WITH ADMIN HEAD"
                                                            required
                                                        />
                                                        {errors.leaseholder_consent_reference && (
                                                            <p className="mt-1 text-xs text-red-600">{errors.leaseholder_consent_reference}</p>
                                                        )}
                                                    </div>
                                                </div>
                                                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-white p-3 text-sm">
                                                    <input
                                                        type="checkbox"
                                                        checked={data.leaseholder_consent_confirmed}
                                                        onChange={(event) => setData('leaseholder_consent_confirmed', event.target.checked)}
                                                        required
                                                        className="mt-0.5 size-4 shrink-0 accent-[#1c5b50]"
                                                    />
                                                    <span>I confirm that the active leaseholder authorized this interment request.</span>
                                                </label>
                                                {errors.leaseholder_consent_confirmed && (
                                                    <p className="mt-1 text-xs text-red-600">{errors.leaseholder_consent_confirmed}</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="mt-4 grid gap-4 @xl:grid-cols-2">
                                    <div>
                                        <label htmlFor="interment-evidence" className={labelClass}>
                                            Authorization Evidence
                                        </label>
                                        <Input
                                            key={data.plot_id}
                                            id="interment-evidence"
                                            className={fieldClass}
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp,application/pdf"
                                            onChange={(event) => setData('authorization_evidence', event.target.files?.[0] ?? null)}
                                        />
                                        <p className="mt-1 text-xs text-[#52665c]">Optional JPG, PNG, WebP, or PDF. Max 5 MB.</p>
                                        {errors.authorization_evidence && (
                                            <p className="mt-1 text-xs text-red-600">{errors.authorization_evidence}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label htmlFor="interment-request-notes" className={labelClass}>
                                            Request Notes
                                        </label>
                                        <Input
                                            id="interment-request-notes"
                                            className={fieldClass}
                                            value={data.service_request_notes}
                                            onChange={(event) => setData('service_request_notes', event.target.value)}
                                            placeholder="Optional requester/authorization notes"
                                        />
                                        {errors.service_request_notes && <p className="mt-1 text-xs text-red-600">{errors.service_request_notes}</p>}
                                    </div>
                                </div>
                            </div>
                        )}

                        {!data.historical && needsPendingDocumentAuthorization && selectedDecedent && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 sm:p-4">
                                <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                                    <div>
                                        <h3 className="text-sm font-semibold text-amber-950">Pending Documents Authorization</h3>
                                        <p className="text-sm text-amber-800">
                                            This verified decedent can be interred, but the authorization reason and follow-up reference will be
                                            recorded.
                                        </p>
                                    </div>
                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                                        Pending Documents
                                    </span>
                                </div>
                                <p className="mt-3 text-xs text-amber-800">
                                    Missing: {selectedDecedent.missing_documents.map((document) => document.label).join(', ')}
                                </p>
                                <div className="mt-4 grid gap-4 @xl:grid-cols-2">
                                    <div>
                                        <label htmlFor="interment-pending-reason" className={labelClass}>
                                            Reason *
                                        </label>
                                        <Input
                                            id="interment-pending-reason"
                                            className={fieldClass}
                                            value={data.pending_document_reason}
                                            onChange={(event) => setData('pending_document_reason', event.target.value)}
                                            placeholder="OLD MANUAL CEMETERY RECORD ENCODING"
                                            required
                                        />
                                        <p className="mt-1 text-xs text-[#52665c]">Example: BURIAL ALLOWED BY ADMIN; DOCUMENTS TO FOLLOW</p>
                                        {errors.pending_document_reason && (
                                            <p className="mt-1 text-xs text-red-600">{errors.pending_document_reason}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label htmlFor="interment-pending-reference" className={labelClass}>
                                            Follow-up Reference *
                                        </label>
                                        <Input
                                            id="interment-pending-reference"
                                            className={fieldClass}
                                            value={data.pending_document_reference}
                                            onChange={(event) => setData('pending_document_reference', event.target.value)}
                                            placeholder="APPROVED BY ADMIN HEAD"
                                            required
                                        />
                                        <p className="mt-1 text-xs text-[#52665c]">Example: LOGBOOK PAGE 12 or MHO/LCR FOLLOW-UP</p>
                                        {errors.pending_document_reference && (
                                            <p className="mt-1 text-xs text-red-600">{errors.pending_document_reference}</p>
                                        )}
                                    </div>
                                </div>
                                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-white p-3 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={data.pending_document_confirmed}
                                        onChange={(event) => setData('pending_document_confirmed', event.target.checked)}
                                        required
                                        className="mt-0.5 size-4 shrink-0 accent-[#1c5b50]"
                                    />
                                    <span>
                                        I confirm that authorized staff allowed this interment while the listed documents are pending follow-up.
                                    </span>
                                </label>
                                {errors.pending_document_confirmed && (
                                    <p className="mt-1 text-xs text-red-600">{errors.pending_document_confirmed}</p>
                                )}
                            </div>
                        )}
                    </section>

                    <section aria-labelledby="interment-review" className={panelClass}>
                        <h2 id="interment-review" className="font-semibold">
                            Review your selection
                        </h2>
                        <dl className="grid gap-3 rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm wrap-anywhere @xl:grid-cols-2">
                            <div>
                                <dt className="text-xs font-semibold text-[#52665c]">Decedent</dt>
                                <dd className="mt-1 font-semibold">{selectedDecedent?.display_name ?? 'None selected'}</dd>
                            </div>
                            <div>
                                <dt className="text-xs font-semibold text-[#52665c]">Plot or niche</dt>
                                <dd className="mt-1 font-semibold">{selectedPlot?.slot_label ?? 'None selected'}</dd>
                                {selectedPlot && <dd className="mt-1 text-xs text-[#52665c]">{plotLocation(selectedPlot)}</dd>}
                            </div>
                        </dl>
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                            <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                                <Link href={returnUrl}>Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={!canConfirm} className="h-11 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                                {processing ? 'Saving...' : 'Confirm Interment'}
                            </Button>
                            {canRecordAnother && (
                                <Button
                                    type="submit"
                                    value="another"
                                    variant="outline"
                                    disabled={!canConfirm}
                                    className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]"
                                >
                                    Save and add another
                                </Button>
                            )}
                        </div>
                    </section>
                </form>
            </div>
        </AppLayout>
    );
}

function StepHeading({ id, step, title, description }: { id: string; step: number; title: string; description: string }) {
    return (
        <div className="flex items-start gap-3 border-b border-[#e3e8e1] pb-3">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#e8f1ec] text-sm font-bold text-[#1c5b50]">
                {step}
            </span>
            <div className="min-w-0">
                <h2 id={id} className="font-semibold">
                    {title}
                </h2>
                <p className="mt-0.5 text-sm text-[#52665c]">{description}</p>
            </div>
        </div>
    );
}

function SearchField({
    id,
    label,
    placeholder,
    value,
    onChange,
}: {
    id: string;
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#52665c]" />
                <Input
                    id={id}
                    type="search"
                    value={value}
                    placeholder={placeholder}
                    onChange={(event) => onChange(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
                    }}
                    className={cn(fieldClass, 'pl-9')}
                />
            </div>
        </>
    );
}

function PickerOption({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onClick}
            className={cn(
                'flex w-full items-start gap-2 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1c5b50]',
                selected ? 'border-[#1c5b50] bg-[#e8f1ec]' : 'border-[#dce2da] bg-white hover:border-[#8db6a8] hover:bg-[#f5f6f1]',
            )}
        >
            <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
            {selected && <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#1c5b50]" />}
        </button>
    );
}

function EmptyState({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div role="status" className="rounded-lg border border-dashed border-[#cbd8cf] bg-[#f5f6f1] p-4 text-sm">
            <p className="font-semibold">{title}</p>
            <p className="mt-1 text-[#52665c]">{children}</p>
        </div>
    );
}
