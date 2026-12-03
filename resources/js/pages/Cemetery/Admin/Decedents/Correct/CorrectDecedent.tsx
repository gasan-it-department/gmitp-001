import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DecedentProfile, IdentityStatusValue, SelectOption, VitalRecordTypeValue } from '@/Core/Types/Cemetery/cemetery';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link, useForm } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, FileCheck2, Loader2, Save } from 'lucide-react';
import { FormEvent, ReactNode } from 'react';
import { DecedentWorkspaceHeading } from '../Components/DecedentWorkspaceHeading';

interface Props {
    municipality: Municipality;
    decedent: { data: DecedentProfile };
    vital_record_options: SelectOption<VitalRecordTypeValue>[];
    identity_status_options: SelectOption<IdentityStatusValue>[];
}

interface CorrectionChanges {
    [key: string]: string | boolean;
    vital_record_type: VitalRecordTypeValue;
    identity_status: IdentityStatusValue;
    has_legal_name: boolean;
    first_name: string;
    last_name: string;
    middle_name: string;
    suffix: string;
    memorial_name: string;
    gender: string;
    date_of_birth: string;
    date_of_death: string;
    registry_number: string;
    cause_of_death: string;
    place_of_death: string;
    notes: string;
}

function correctionValues(record: DecedentProfile): CorrectionChanges {
    return {
        vital_record_type: record.vital_record_type,
        identity_status: record.identity_status,
        has_legal_name: record.has_legal_name,
        first_name: record.first_name ?? '',
        last_name: record.last_name ?? '',
        middle_name: record.middle_name ?? '',
        suffix: record.suffix ?? '',
        memorial_name: record.memorial_name ?? '',
        gender: record.gender ?? '',
        date_of_birth: record.date_of_birth ?? '',
        date_of_death: record.date_of_death ?? '',
        registry_number: record.registry_number ?? '',
        cause_of_death: record.cause_of_death ?? '',
        place_of_death: record.place_of_death ?? '',
        notes: record.notes ?? '',
    };
}

export default function CorrectDecedent({ municipality, decedent, vital_record_options, identity_status_options }: Props) {
    const record = decedent.data;
    const original = correctionValues(record);
    const form = useForm<{ version: number; changes: CorrectionChanges; reason: string; evidence: File | null }>({
        version: record.version,
        changes: original,
        reason: '',
        evidence: null,
    });
    const displayName =
        record.identity_status === 'unidentified'
            ? `UNIDENTIFIED - ${record.unidentified_details?.case_reference ?? record.id}`
            : record.has_legal_name
              ? [record.last_name, record.first_name, record.middle_name, record.suffix].filter(Boolean).join(', ')
              : `${record.memorial_name ?? 'Unnamed'} (Memorial)`;
    const profileUrl = cemetery.admin.decedents.profile.page.url([municipality.slug, record.id]);
    const hasChanges = Object.entries(form.data.changes).some(([field, value]) => original[field] !== value);
    const canApply = !form.processing && hasChanges && Boolean(form.data.reason.trim() && form.data.evidence);

    const setChange = <K extends keyof CorrectionChanges>(field: K, value: CorrectionChanges[K]) => {
        form.setData('changes', { ...form.data.changes, [field]: value });
    };

    const changeIdentityStatus = (identityStatus: IdentityStatusValue) => {
        form.setData('changes', {
            ...form.data.changes,
            identity_status: identityStatus,
            ...(identityStatus === 'unidentified'
                ? {
                      has_legal_name: false,
                      first_name: '',
                      last_name: '',
                      middle_name: '',
                      suffix: '',
                      memorial_name: '',
                      gender: '',
                      date_of_birth: '',
                  }
                : {}),
        });
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!canApply) return;

        form.post(`/api/decedents/${record.id}/correct`, {
            forceFormData: true,
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: true,
        });
    };

    return (
        <AppLayout>
            <Head title={`Correct ${displayName}`} />

            <div className="decedent-workspace">
                <div className="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
                    <DecedentWorkspaceHeading title="Correct Decedent Record" description={`${displayName} / Version ${record.version}`}>
                        <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                            <Link href={profileUrl}>
                                <ArrowLeft aria-hidden="true" />
                                Back to profile
                            </Link>
                        </Button>
                    </DecedentWorkspaceHeading>

                    <aside className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 sm:p-4">
                        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                        <div>
                            <p className="font-semibold">Verified record</p>
                            <p className="mt-1">
                                The audit history keeps the original and corrected values, your reason, and the supporting evidence.
                            </p>
                        </div>
                    </aside>

                    <form onSubmit={submit} className="decedent-form space-y-4 sm:space-y-6">
                        <div className="grid items-start gap-4 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                            <Section id="correction-current" title="Current Verified Values" description="The record as it is saved now.">
                                <dl className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @4xl:grid-cols-1">
                                    <CurrentValue label="Record type" value={record.vital_record_label} />
                                    <CurrentValue label="Identity status" value={record.identity_status} />
                                    <CurrentValue label="Legal name" value={record.has_legal_name ? 'Yes' : 'No'} />
                                    <CurrentValue label="Display name" value={displayName} />
                                    <CurrentValue label="Sex" value={record.gender} />
                                    <CurrentValue label="Date of birth" value={record.date_of_birth} />
                                    <CurrentValue label="Date of death" value={record.date_of_death} />
                                    <CurrentValue label="Registry number" value={record.registry_number} />
                                    <CurrentValue label="Place of death" value={record.place_of_death} />
                                    <CurrentValue label="Cause of death" value={record.cause_of_death} />
                                </dl>
                            </Section>

                            <Section
                                id="correction-proposed"
                                title="Proposed Corrected Values"
                                description="Edit only the fields that need to change."
                            >
                                <div className="decedent-form-fields">
                                    <Field label="Vital record type">
                                        <select
                                            value={form.data.changes.vital_record_type}
                                            onChange={(event) => setChange('vital_record_type', event.target.value as VitalRecordTypeValue)}
                                            className="w-full rounded-md border bg-white px-3 text-base md:text-sm"
                                        >
                                            {vital_record_options.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Identity status">
                                        <select
                                            value={form.data.changes.identity_status}
                                            onChange={(event) => changeIdentityStatus(event.target.value as IdentityStatusValue)}
                                            className="w-full rounded-md border bg-white px-3 text-base md:text-sm"
                                        >
                                            {identity_status_options.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>

                                    {form.data.changes.identity_status === 'identified' && (
                                        <label className="col-span-full flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[#dce2da] bg-[#edf4ef] px-3 py-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="size-4 shrink-0"
                                                checked={form.data.changes.has_legal_name}
                                                onChange={(event) => setChange('has_legal_name', event.target.checked)}
                                            />
                                            Has a recorded legal name
                                        </label>
                                    )}

                                    {form.data.changes.identity_status === 'identified' && form.data.changes.has_legal_name && (
                                        <>
                                            <Field label="First name">
                                                <Input
                                                    value={form.data.changes.first_name}
                                                    onChange={(event) => setChange('first_name', event.target.value)}
                                                />
                                            </Field>
                                            <Field label="Last name">
                                                <Input
                                                    value={form.data.changes.last_name}
                                                    onChange={(event) => setChange('last_name', event.target.value)}
                                                />
                                            </Field>
                                            <Field label="Middle name">
                                                <Input
                                                    value={form.data.changes.middle_name}
                                                    onChange={(event) => setChange('middle_name', event.target.value)}
                                                />
                                            </Field>
                                            <Field label="Suffix">
                                                <Input
                                                    value={form.data.changes.suffix}
                                                    onChange={(event) => setChange('suffix', event.target.value)}
                                                />
                                            </Field>
                                        </>
                                    )}

                                    {form.data.changes.identity_status === 'identified' && !form.data.changes.has_legal_name && (
                                        <Field label="Memorial display name" className="col-span-full">
                                            <Input
                                                value={form.data.changes.memorial_name}
                                                onChange={(event) => setChange('memorial_name', event.target.value)}
                                            />
                                        </Field>
                                    )}

                                    {form.data.changes.identity_status === 'identified' && (
                                        <>
                                            <Field label="Sex">
                                                <select
                                                    value={form.data.changes.gender}
                                                    onChange={(event) => setChange('gender', event.target.value)}
                                                    className="w-full rounded-md border bg-white px-3 text-base md:text-sm"
                                                >
                                                    <option value="">Select sex</option>
                                                    <option value="MALE">Male</option>
                                                    <option value="FEMALE">Female</option>
                                                    <option value="INDETERMINATE">Indeterminate</option>
                                                </select>
                                            </Field>
                                            <Field label="Date of birth">
                                                <Input
                                                    type="date"
                                                    value={form.data.changes.date_of_birth}
                                                    onChange={(event) => setChange('date_of_birth', event.target.value)}
                                                />
                                            </Field>
                                        </>
                                    )}

                                    <Field label="Date of death">
                                        <Input
                                            type="date"
                                            value={form.data.changes.date_of_death}
                                            onChange={(event) => setChange('date_of_death', event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Civil registry number">
                                        <Input
                                            value={form.data.changes.registry_number}
                                            onChange={(event) => setChange('registry_number', event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Place of death">
                                        <Input
                                            value={form.data.changes.place_of_death}
                                            onChange={(event) => setChange('place_of_death', event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Cause of death">
                                        <Input
                                            value={form.data.changes.cause_of_death}
                                            onChange={(event) => setChange('cause_of_death', event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Notes" className="col-span-full">
                                        <Textarea
                                            value={form.data.changes.notes}
                                            onChange={(event) => setChange('notes', event.target.value)}
                                            className="min-h-24"
                                        />
                                    </Field>
                                </div>
                            </Section>
                        </div>

                        <Section
                            id="correction-evidence"
                            title="Reason and Evidence"
                            description="Both are required for a correction to a verified record."
                        >
                            <div className="decedent-form-fields">
                                <Field label="Reason for correction *">
                                    <Textarea
                                        required
                                        maxLength={2000}
                                        value={form.data.reason}
                                        onChange={(event) => form.setData('reason', event.target.value)}
                                        placeholder="Explain why the verified record must be corrected."
                                        className="min-h-28"
                                    />
                                </Field>
                                <Field label="Supporting evidence *" help="JPEG, PNG, WebP, or PDF up to 10 MB.">
                                    <Input
                                        required
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                        onChange={(event) => form.setData('evidence', event.target.files?.[0] ?? null)}
                                    />
                                </Field>
                            </div>
                        </Section>

                        {Object.keys(form.errors).length > 0 && (
                            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                                <p className="font-semibold">Check the correction before saving</p>
                                <ul className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
                                    {Object.entries(form.errors).map(([field, message]) => (
                                        <li key={field}>{String(message)}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <footer className="flex flex-col-reverse gap-2 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-4 @md:flex-row @md:justify-end">
                            <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                                <Link href={profileUrl}>Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={!canApply} className="h-11 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                                {form.processing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
                                {form.processing ? 'Applying Correction...' : 'Apply Correction'}
                            </Button>
                        </footer>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="min-w-0 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-5">
            <div className="mb-4 flex items-start gap-3 border-b border-[#e3e8e1] pb-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#e8f1ec] text-[#1c5b50]">
                    <FileCheck2 size={17} aria-hidden="true" />
                </span>
                <div>
                    <h2 id={id} className="font-semibold">
                        {title}
                    </h2>
                    <p className="mt-0.5 text-sm text-[#52665c]">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function Field({ label, className = '', help, children }: { label: string; className?: string; help?: string; children: ReactNode }) {
    return (
        <div className={`min-w-0 space-y-2 [&_:is(input,select)]:min-h-11 [&_:is(input,select,textarea)]:border-[#cbd8cf] ${className}`}>
            <label className="block space-y-1.5">
                <span className="block text-sm font-medium">{label}</span>
                {children}
            </label>
            {help && <p className="text-xs text-[#52665c]">{help}</p>}
        </div>
    );
}

function CurrentValue({ label, value }: { label: string; value: string | null }) {
    return (
        <div className="min-w-0 rounded-lg border border-[#dce2da] bg-[#f5f6f1] p-2.5 wrap-anywhere">
            <dt className="text-xs font-medium text-[#52665c]">{label}</dt>
            <dd className="mt-1 text-sm font-semibold">{value || 'Not recorded'}</dd>
        </div>
    );
}
