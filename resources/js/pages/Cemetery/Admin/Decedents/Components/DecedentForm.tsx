import { BarangaySelect } from '@/components/Shared/BarangaySelect';
import { MunicipalitySelect } from '@/components/Shared/MunicipalitySelect';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DecedentProfile, IdentityStatusValue, RegisterDecedentForm, SelectOption, VitalRecordTypeValue } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { cn } from '@/lib/utils';
import cemetery from '@/routes/cemetery';
import { Head, Link, useForm } from '@inertiajs/react';
import { FileText, Folder, HelpCircle, Image, Info, MapPin, Save, Send, User, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DecedentIdentityCheck, type DecedentIdentityKind } from '../Register/DecedentIdentityCheck';
import { DecedentWorkspaceHeading } from './DecedentWorkspaceHeading';

interface Props {
    municipality: MunicipalityType;
    mode: 'create' | 'edit';
    record?: DecedentProfile;
    vitalRecordOptions: SelectOption<VitalRecordTypeValue>[];
    identityStatusOptions: SelectOption<IdentityStatusValue>[];
}

export default function DecedentForm({ municipality, mode, record, vitalRecordOptions, identityStatusOptions }: Props) {
    const registering = mode === 'create';
    const [showIdentityCheck, setShowIdentityCheck] = useState(registering);
    const form = useForm<RegisterDecedentForm>({
        vital_record_type: record?.vital_record_type ?? 'death',
        identity_status: record?.identity_status ?? 'identified',
        has_legal_name: record?.has_legal_name ?? true,
        submission_intent: 'draft',
        version: record?.version,
        first_name: record?.first_name ?? '',
        middle_name: record?.middle_name ?? '',
        last_name: record?.last_name ?? '',
        suffix: record?.suffix ?? '',
        memorial_name: record?.memorial_name ?? '',
        gender: (record?.gender as RegisterDecedentForm['gender']) ?? '',
        date_of_birth: record?.date_of_birth ?? '',
        date_of_death: record?.date_of_death ?? '',
        date_of_registration: record?.date_of_registration ?? '',
        registry_number: record?.registry_number ?? '',
        cause_of_death: record?.cause_of_death ?? '',
        place_of_death: record?.place_of_death ?? '',
        notes: record?.notes ?? '',
        psgc_municipality_id: record?.psgc_municipality_id ?? '',
        psgc_barangay_code: record?.psgc_barangay_code ?? '',
        street_name: record?.street_name ?? '',
        avatar: null,
        unidentified_details: {
            case_reference: record?.unidentified_details?.case_reference ?? '',
            found_location: record?.unidentified_details?.found_location ?? '',
            date_found: record?.unidentified_details?.date_found ?? '',
            reported_by: record?.unidentified_details?.reported_by ?? '',
            reporting_agency: record?.unidentified_details?.reporting_agency ?? '',
            estimated_age: record?.unidentified_details?.estimated_age ?? '',
            estimated_sex: (record?.unidentified_details?.estimated_sex as RegisterDecedentForm['unidentified_details']['estimated_sex']) ?? '',
            distinguishing_features: record?.unidentified_details?.distinguishing_features ?? '',
            physical_description: record?.unidentified_details?.physical_description ?? '',
            requires_medico_legal: record?.unidentified_details?.requires_medico_legal ?? true,
        },
    });

    const errors = form.errors as Record<string, string>;
    const title = mode === 'create' ? 'Register Decedent' : 'Edit Decedent Draft';
    const setNested = <K extends keyof RegisterDecedentForm>(key: K, value: RegisterDecedentForm[K]) => {
        form.setData((data) => ({ ...data, [key]: value }));
    };

    const submit = (intent: 'draft' | 'submit') => {
        form.transform((data) => ({
            ...data,
            submission_intent: intent,
            ...(mode === 'edit' ? { _method: 'put' } : {}),
        }));
        const options = {
            forceFormData: true,
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: true,
        };
        if (mode === 'create') {
            form.post('/api/decedents/store', options);
        } else if (record) {
            form.post(`/api/decedents/${record.id}`, options);
        }
    };

    const changeIdentityStatus = (value: IdentityStatusValue) => {
        form.setData((data) => ({
            ...data,
            identity_status: value,
            ...(value === 'unidentified'
                ? {
                      has_legal_name: false,
                      first_name: '',
                      middle_name: '',
                      last_name: '',
                      suffix: '',
                      memorial_name: '',
                      date_of_birth: '',
                      gender: '' as const,
                  }
                : {}),
        }));
    };

    const changeRegistrationIdentityKind = (kind: DecedentIdentityKind) => {
        form.setData((data) => ({
            ...data,
            identity_status: kind === 'unidentified' ? 'unidentified' : 'identified',
            has_legal_name: kind === 'legal_name',
            ...(kind !== 'legal_name' ? { first_name: '', middle_name: '', last_name: '', suffix: '' } : {}),
            ...(kind !== 'memorial_name' ? { memorial_name: '' } : {}),
            ...(kind === 'unidentified' ? { date_of_birth: '', gender: '' as const } : {}),
        }));
    };

    const goToStep = (identityCheck: boolean) => {
        setShowIdentityCheck(identityCheck);
        window.scrollTo(0, 0);
    };

    if (registering && showIdentityCheck) {
        return (
            <DecedentIdentityCheck
                municipalitySlug={municipality.slug}
                identity={form.data}
                kind={form.data.identity_status === 'unidentified' ? 'unidentified' : form.data.has_legal_name ? 'legal_name' : 'memorial_name'}
                onFieldChange={setNested}
                onKindChange={changeRegistrationIdentityKind}
                onContinue={() => goToStep(false)}
            />
        );
    }

    return (
        <div className="decedent-workspace">
            <Head title={title} />
            <form className="decedent-form mx-auto max-w-7xl space-y-4 sm:space-y-6">
                <DecedentWorkspaceHeading
                    title={title}
                    description={
                        registering
                            ? 'Step 2 of 2: Complete the registration details.'
                            : 'Cemetery operational record. Civil registry documents remain the legal source.'
                    }
                >
                    {registering && (
                        <Button type="button" variant="outline" disabled={form.processing} onClick={() => goToStep(true)}>
                            Back to identity check
                        </Button>
                    )}
                    {record && (
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 uppercase">v{record.version}</span>
                    )}
                </DecedentWorkspaceHeading>

                <div className="decedent-form-layout grid gap-4 sm:gap-5">
                    {/* Main Content Column */}
                    <div className="min-w-0 space-y-4 sm:space-y-5">
                        {errors.record && <Alert text={errors.record} />}
                        {errors.version && <Alert text={errors.version} />}

                        <Card
                            icon={Folder}
                            title="Record Classification"
                            description="A child born alive uses Death; Fetal Death is a separate PSA vital record."
                        >
                            <div className="decedent-form-fields decedent-form-fields--three">
                                <SelectField
                                    label="Vital Record Type"
                                    value={form.data.vital_record_type}
                                    options={vitalRecordOptions}
                                    onChange={(value) => setNested('vital_record_type', value as VitalRecordTypeValue)}
                                />
                                <SelectField
                                    label="Identity Status"
                                    value={form.data.identity_status}
                                    options={identityStatusOptions}
                                    disabled={registering}
                                    onChange={(value) => changeIdentityStatus(value as IdentityStatusValue)}
                                />
                                {form.data.identity_status === 'identified' && (
                                    <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                                        <input
                                            type="checkbox"
                                            checked={form.data.has_legal_name}
                                            disabled={registering}
                                            onChange={(event) => setNested('has_legal_name', event.target.checked)}
                                        />
                                        Has a legal registered name
                                    </label>
                                )}
                            </div>
                        </Card>

                        <Card icon={User} title="Identity And Vital Information">
                            {registering && form.data.identity_status === 'identified' && (
                                <p className="mb-3 text-sm text-[#52665c]">
                                    To change the name or birth and death dates, go back to the identity check.
                                </p>
                            )}
                            {form.data.identity_status === 'identified' && form.data.has_legal_name ? (
                                <div className="decedent-form-fields decedent-form-fields--four">
                                    <Input
                                        label="First Name"
                                        uppercase
                                        readOnly={registering}
                                        value={form.data.first_name}
                                        onChange={(value) => setNested('first_name', value)}
                                        error={errors.first_name}
                                    />
                                    <Input
                                        label="Middle Name"
                                        uppercase
                                        readOnly={registering}
                                        value={form.data.middle_name}
                                        onChange={(value) => setNested('middle_name', value)}
                                    />
                                    <Input
                                        label="Last Name"
                                        uppercase
                                        readOnly={registering}
                                        value={form.data.last_name}
                                        onChange={(value) => setNested('last_name', value)}
                                        error={errors.last_name}
                                    />
                                    <Input
                                        label="Suffix"
                                        uppercase
                                        readOnly={registering}
                                        value={form.data.suffix}
                                        onChange={(value) => setNested('suffix', value)}
                                    />
                                </div>
                            ) : form.data.identity_status === 'identified' ? (
                                <Input
                                    label="Memorial Display Name"
                                    uppercase
                                    readOnly={registering}
                                    value={form.data.memorial_name}
                                    onChange={(value) => setNested('memorial_name', value)}
                                    error={errors.memorial_name}
                                />
                            ) : (
                                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                                    The system will generate a permanent unidentified case reference when none is supplied.
                                </p>
                            )}

                            <div className="decedent-form-fields decedent-form-fields--four mt-4">
                                {form.data.identity_status === 'identified' && (
                                    <Input
                                        type="date"
                                        label="Date of Birth"
                                        readOnly={registering}
                                        value={form.data.date_of_birth}
                                        onChange={(value) => setNested('date_of_birth', value)}
                                        error={errors.date_of_birth}
                                    />
                                )}
                                <Input
                                    type="date"
                                    label={form.data.identity_status === 'unidentified' ? 'Date of Death (if established)' : 'Date of Death'}
                                    readOnly={registering && form.data.identity_status === 'identified'}
                                    value={form.data.date_of_death}
                                    onChange={(value) => setNested('date_of_death', value)}
                                    error={errors.date_of_death}
                                />
                                <Input
                                    type="date"
                                    label="Registration Date (if known)"
                                    value={form.data.date_of_registration}
                                    onChange={(value) => setNested('date_of_registration', value)}
                                    error={errors.date_of_registration}
                                />
                                {form.data.identity_status === 'identified' && (
                                    <SelectField
                                        label="Sex"
                                        value={form.data.gender}
                                        options={[
                                            { value: 'MALE', label: 'Male' },
                                            { value: 'FEMALE', label: 'Female' },
                                            { value: 'INDETERMINATE', label: 'Indeterminate' },
                                        ]}
                                        onChange={(value) => setNested('gender', value as RegisterDecedentForm['gender'])}
                                    />
                                )}
                            </div>
                            <div className="decedent-form-fields decedent-form-fields--three mt-4">
                                <Input
                                    label={form.data.identity_status === 'unidentified' ? 'LCR Registry Number (if issued)' : 'Civil Registry Number'}
                                    value={form.data.registry_number}
                                    onChange={(value) => setNested('registry_number', value)}
                                    error={errors.registry_number}
                                />
                                <Input
                                    label="Place of Death"
                                    value={form.data.place_of_death}
                                    onChange={(value) => setNested('place_of_death', value)}
                                />
                                <Input
                                    label="Cause of Death"
                                    value={form.data.cause_of_death}
                                    onChange={(value) => setNested('cause_of_death', value)}
                                />
                            </div>
                        </Card>

                        {form.data.identity_status === 'unidentified' && (
                            <Card
                                icon={HelpCircle}
                                title="Unidentified Person Case"
                                description="Keep the case reference and identifying observations even after later identification."
                            >
                                <div className="decedent-form-fields decedent-form-fields--three">
                                    <Input
                                        label="Case Reference (optional)"
                                        value={form.data.unidentified_details.case_reference}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, case_reference: value })
                                        }
                                    />
                                    <Input
                                        label="Found Location"
                                        value={form.data.unidentified_details.found_location}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, found_location: value })
                                        }
                                        error={errors['unidentified_details.found_location']}
                                    />
                                    <Input
                                        type="date"
                                        label="Date Found"
                                        value={form.data.unidentified_details.date_found}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, date_found: value })
                                        }
                                        error={errors['unidentified_details.date_found']}
                                    />
                                    <Input
                                        label="Reporting Agency"
                                        value={form.data.unidentified_details.reporting_agency}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, reporting_agency: value })
                                        }
                                        error={errors['unidentified_details.reporting_agency']}
                                    />
                                    <Input
                                        label="Reported By"
                                        value={form.data.unidentified_details.reported_by}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, reported_by: value })
                                        }
                                    />
                                    <Input
                                        label="Estimated Age"
                                        value={form.data.unidentified_details.estimated_age}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, estimated_age: value })
                                        }
                                    />
                                    <SelectField
                                        label="Estimated Sex"
                                        value={form.data.unidentified_details.estimated_sex}
                                        options={[
                                            { value: 'MALE', label: 'Male' },
                                            { value: 'FEMALE', label: 'Female' },
                                            { value: 'INDETERMINATE', label: 'Indeterminate' },
                                        ]}
                                        onChange={(value) =>
                                            setNested('unidentified_details', {
                                                ...form.data.unidentified_details,
                                                estimated_sex: value as RegisterDecedentForm['unidentified_details']['estimated_sex'],
                                            })
                                        }
                                    />
                                </div>
                                <div className="decedent-form-fields mt-4">
                                    <TextField
                                        label="Physical Description"
                                        value={form.data.unidentified_details.physical_description}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, physical_description: value })
                                        }
                                        error={errors['unidentified_details.physical_description']}
                                    />
                                    <TextField
                                        label="Distinguishing Features"
                                        value={form.data.unidentified_details.distinguishing_features}
                                        onChange={(value) =>
                                            setNested('unidentified_details', { ...form.data.unidentified_details, distinguishing_features: value })
                                        }
                                    />
                                </div>
                                <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={form.data.unidentified_details.requires_medico_legal}
                                        onChange={(event) =>
                                            setNested('unidentified_details', {
                                                ...form.data.unidentified_details,
                                                requires_medico_legal: event.target.checked,
                                            })
                                        }
                                    />{' '}
                                    Medico-legal report required
                                </label>
                            </Card>
                        )}

                        <Card icon={MapPin} title="Historical Address Snapshot">
                            <div className="decedent-form-fields decedent-form-fields--three">
                                <MunicipalitySelect
                                    provinceId="28"
                                    value={form.data.psgc_municipality_id}
                                    onChange={(value) => setNested('psgc_municipality_id', value)}
                                />
                                <BarangaySelect
                                    municipalityId={form.data.psgc_municipality_id}
                                    value={form.data.psgc_barangay_code}
                                    onChange={(selection) => setNested('psgc_barangay_code', selection.psgc_code)}
                                />
                                <Input label="Street / Purok" value={form.data.street_name} onChange={(value) => setNested('street_name', value)} />
                            </div>
                        </Card>
                    </div>

                    {/* Sidebar Column */}
                    <div className="min-w-0 space-y-4 sm:space-y-5">
                        <Card icon={FileText} title="Notes / Remarks" description="Add any administrative notes regarding this registry.">
                            <TextField label="Administrative Notes" value={form.data.notes} onChange={(value) => setNested('notes', value)} />
                        </Card>

                        <Card icon={Image} title="Profile Photo" description="Private profile photo for visual identification.">
                            <input
                                type="file"
                                aria-label="Profile photo"
                                accept="image/*"
                                onChange={(event) => setNested('avatar', event.target.files?.[0] ?? null)}
                                className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-full file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                            />
                            {registering && form.data.avatar && (
                                <p className="mt-2 text-xs text-[#52665c]">Selected photo: {form.data.avatar.name}</p>
                            )}
                        </Card>

                        <Card icon={Info} title="Portal Guide" description="Important rules">
                            <ul className="ml-4 list-disc space-y-2 text-sm text-slate-600">
                                <li>
                                    <strong>Identity Status:</strong> Unidentified cases auto-generate a case reference if left blank.
                                </li>
                                <li>
                                    <strong>Legal Name:</strong> Uncheck if the decedent has no official LCR registration name.
                                </li>
                                <li>
                                    <strong>Fetal Deaths:</strong> Must include gestational details.
                                </li>
                            </ul>
                        </Card>
                    </div>
                </div>

                <footer className="decedent-form-actions grid gap-2 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-4">
                    <Button type="button" size="lg" variant="outline" disabled={form.processing} onClick={() => submit('draft')}>
                        <Save aria-hidden="true" />
                        Save Draft
                    </Button>
                    <Button
                        type="button"
                        size="lg"
                        className="bg-[#1c5b50] text-white hover:bg-[#16473e]"
                        disabled={form.processing}
                        onClick={() => submit('submit')}
                    >
                        <Send aria-hidden="true" />
                        Submit for Review
                    </Button>
                    <Button asChild size="lg" variant="ghost">
                        <Link href={cemetery.admin.decedents.list.page.url({ municipality: municipality.slug })}>Cancel</Link>
                    </Button>
                </footer>
            </form>
        </div>
    );
}

function Card({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description?: string; children: ReactNode }) {
    return (
        <section className="min-w-0 rounded-xl border border-[#dce2da] bg-white">
            <div className="flex items-start gap-3 border-b border-[#e5ebe5] p-3 sm:p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#e8f1ec] text-[#1c5b50]">
                    <Icon className="size-5" aria-hidden="true" />
                </div>
                <div>
                    <h2 className="text-base font-semibold">{title}</h2>
                    {description && <p className="text-sm text-[#52665c]">{description}</p>}
                </div>
            </div>
            <div className="p-3 sm:p-4">{children}</div>
        </section>
    );
}

function Input({
    label,
    value,
    onChange,
    type = 'text',
    error,
    uppercase = false,
    readOnly = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    error?: string;
    uppercase?: boolean;
    readOnly?: boolean;
}) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <input
                type={type}
                value={value}
                readOnly={readOnly}
                onChange={(event) => onChange(event.target.value)}
                className={cn(
                    'mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#d6dfd9] bg-white px-3 py-2 text-base text-slate-900 focus:border-[#1c5b50] focus:ring-2 focus:ring-[#1c5b50]/20 focus:outline-none sm:text-sm',
                    uppercase && 'uppercase',
                    readOnly && 'bg-slate-50',
                )}
            />
            {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
        </label>
    );
}

function TextField({ label, value, onChange, error }: { label: string; value: string; onChange: (value: string) => void; error?: string }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <Textarea
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 block min-h-[100px] w-full rounded-lg border border-[#d6dfd9] bg-white px-3 py-2 text-base text-slate-900 focus:border-[#1c5b50] focus:ring-2 focus:ring-[#1c5b50]/20 focus:outline-none sm:text-sm"
            />
            {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
        </label>
    );
}

function SelectField({
    label,
    value,
    options,
    onChange,
    disabled,
}: {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    disabled?: boolean;
}) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <Select value={value} onValueChange={onChange} disabled={disabled}>
                <SelectTrigger
                    aria-label={label}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-[#d6dfd9] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1c5b50] focus:ring-2 focus:ring-[#1c5b50]/20 focus:outline-none"
                >
                    <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                    {options.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </label>
    );
}

function Alert({ text }: { text: string }) {
    return <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 shadow-sm">{text}</div>;
}
