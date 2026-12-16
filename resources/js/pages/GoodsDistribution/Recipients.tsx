import BeginGoodsRegistrationController from '@/actions/App/External/Api/Controllers/GoodsDistribution/BeginGoodsRegistrationController';
import CheckGoodsRecipientController from '@/actions/App/External/Api/Controllers/GoodsDistribution/CheckGoodsRecipientController';
import ListBeneficiaryController from '@/actions/App/External/Web/Controllers/ActionCenter/Admin/Beneficiary/ListBeneficiaryController';
import ShowBeneficiaryProfileController from '@/actions/App/External/Web/Controllers/ActionCenter/Admin/Beneficiary/ShowBeneficiaryProfileController';
import ShowHouseholdProfileController from '@/actions/App/External/Web/Controllers/ActionCenter/Admin/Household/ShowHouseholdProfileController';
import { Button } from '@/components/ui/button';
import type { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import { RegistrationIdentityCheck } from '@/pages/ActionCenter/Admin/Walkin/Components/RegistrationIdentityCheck';
import goodsDistributionRoutes from '@/routes/goodsDistribution';
import { Link, useForm, usePage } from '@inertiajs/react';
import { Package, Plus, Search, UserPlus, UserRound, Users } from 'lucide-react';
import { DirectoryLayout, DirectoryStatus } from './Inventory/DirectoryLayout';

interface Household {
    id: string;
    household_code: string | null;
    barangay: string | null;
    street: string | null;
    head_name: string | null;
}

interface Recipient {
    id: string;
    full_name: string;
    beneficiary_number: string | null;
    birth_date: string | null;
    is_active: boolean;
    identity_verified: boolean;
    active_member_id: string | null;
    relationship: string | null;
    household: Household;
    roster: Array<{ id: string; beneficiary_id: string | null; full_name: string; relationship: string | null }>;
}

interface Props {
    recipient: { data: Recipient } | Recipient | null;
    canManage: boolean;
    canCorrect: boolean;
    canIntakeDistribution?: boolean;
    canViewGoodsProfile?: boolean;
}

export default function Recipients({ recipient, canManage, canCorrect, canIntakeDistribution, canViewGoodsProfile = false }: Props) {
    const { currentMunicipality } = usePage<{ currentMunicipality: Municipality }>().props;
    const slug = currentMunicipality.slug;
    const selected = recipient && ('data' in recipient ? recipient.data : recipient);
    const { data, setData, post, processing, errors, transform, clearErrors } = useForm({
        first_name: '',
        middle_name: '',
        last_name: '',
        suffix: '',
        birth_date: '',
        identity_check_context: '',
        different_person_reason: '',
    });
    const identity = {
        first_name: data.first_name,
        middle_name: data.middle_name,
        last_name: data.last_name,
        suffix: data.suffix,
        birth_date: data.birth_date,
    };

    const beginRegistration = (context: string, reason: string | null) => {
        if (processing || !canManage) return;
        transform((current) => ({ ...current, identity_check_context: context, different_person_reason: reason ?? '' }));
        post(BeginGoodsRegistrationController.url(), {
            headers: { 'X-Municipality-Slug': slug },
            onError: () => setData('identity_check_context', ''),
        });
    };

    return (
        <DirectoryLayout
            title={selected ? 'Selected recipient' : 'Recipient registration'}
            rootHref={goodsDistributionRoutes.recipients.url({ municipality: slug })}
            actions={
                <Button variant="outline" className="border-[#dfe6e1] shadow-none" asChild>
                    {selected ? (
                        <Link href={goodsDistributionRoutes.recipients.url({ municipality: slug })}>
                            <Search /> Find another recipient
                        </Link>
                    ) : (
                        <Link href={ListBeneficiaryController.url({ municipality: slug })}>
                            <Users /> Beneficiary registry
                        </Link>
                    )}
                </Button>
            }
        >
            {selected ? (
                <section aria-label="Recipient details" className="space-y-5 text-sm [overflow-wrap:anywhere]">
                    <div className="rounded-lg border border-[#dfe6e1] bg-white">
                        <div className="flex flex-col gap-4 p-4 sm:p-5 @min-[640px]/goods:flex-row @min-[640px]/goods:items-center @min-[640px]/goods:justify-between">
                            <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-xl font-semibold">{selected.full_name}</h2>
                                    <DirectoryStatus active={selected.is_active} />
                                </div>
                                <div className="flex flex-wrap gap-x-5 gap-y-2 font-medium text-[#245e4f]">
                                    {canViewGoodsProfile && (
                                        <Link
                                            className="inline-flex items-center gap-1.5 hover:underline"
                                            href={goodsDistributionRoutes.recipient.show.url({ municipality: slug, beneficiaryId: selected.id })}
                                        >
                                            <Package className="size-4" /> Goods profile
                                        </Link>
                                    )}
                                    <Link
                                        className="inline-flex items-center gap-1.5 hover:underline"
                                        href={ShowBeneficiaryProfileController.url({ municipality: slug, beneficiaryId: selected.id })}
                                    >
                                        <UserRound className="size-4" /> Beneficiary profile
                                    </Link>
                                </div>
                            </div>
                            {canIntakeDistribution && (
                                <Button asChild className="bg-[#245e4f] text-white shadow-none hover:bg-[#1c4c3f]">
                                    <Link
                                        href={`${goodsDistributionRoutes.requests.create.url({ municipality: slug })}?beneficiary_id=${selected.id}`}
                                    >
                                        <Plus /> New distribution request
                                    </Link>
                                </Button>
                            )}
                        </div>
                        {!selected.is_active && (
                            <p role="alert" className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                                This beneficiary is inactive or merged. Review the profile before proceeding.
                            </p>
                        )}
                        <dl className="grid grid-cols-2 gap-4 border-t border-[#e8ede9] p-4 sm:p-5 @min-[760px]/goods:grid-cols-4 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-[#60716a]">
                            <div>
                                <dt>Beneficiary number</dt>
                                <dd>{selected.beneficiary_number ?? 'Not recorded'}</dd>
                            </div>
                            <div>
                                <dt>Birth date</dt>
                                <dd>{selected.birth_date ?? 'Not recorded'}</dd>
                            </div>
                            <div>
                                <dt>Identity</dt>
                                <dd className={selected.identity_verified ? 'text-[#245e4f]' : 'text-amber-800'}>
                                    {selected.identity_verified ? 'Verified' : 'Pending verification'}
                                </dd>
                            </div>
                            <div>
                                <dt>Household membership</dt>
                                <dd>{selected.active_member_id ? 'Active' : 'Needs review'}</dd>
                            </div>
                        </dl>
                    </div>
                    <section className="overflow-hidden rounded-lg border border-[#dfe6e1] bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                            <h3 className="flex items-center gap-2 font-semibold">
                                <Users className="size-4 text-[#245e4f]" /> Household
                                <span className="font-normal text-[#60716a]">
                                    ({selected.roster.length} active {selected.roster.length === 1 ? 'member' : 'members'})
                                </span>
                            </h3>
                            <Link
                                href={ShowHouseholdProfileController.url({ municipality: slug, householdId: selected.household.id })}
                                className="font-medium text-[#245e4f] hover:underline"
                            >
                                Manage household
                            </Link>
                        </div>
                        <dl className="grid gap-3 border-t border-[#e8ede9] p-4 sm:px-5 @min-[640px]/goods:grid-cols-3 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-[#60716a]">
                            <div>
                                <dt>Household code</dt>
                                <dd>{selected.household.household_code ?? 'Not recorded'}</dd>
                            </div>
                            <div>
                                <dt>Household head</dt>
                                <dd>{selected.household.head_name ?? 'Not assigned'}</dd>
                            </div>
                            <div>
                                <dt>Address</dt>
                                <dd>{[selected.household.street, selected.household.barangay].filter(Boolean).join(', ') || 'Not recorded'}</dd>
                            </div>
                        </dl>
                        <table className="w-full table-fixed text-left text-sm">
                            <thead className="hidden border-y border-[#e8ede9] bg-[#f8faf9] text-xs text-[#75827c] @min-[640px]/goods:table-header-group">
                                <tr>
                                    <th className="px-5 py-3 font-medium">Member</th>
                                    <th className="px-5 py-3 font-medium">Relationship to head</th>
                                </tr>
                            </thead>
                            <tbody>
                                {selected.roster.map((member) => (
                                    <tr
                                        key={member.id}
                                        className="grid grid-cols-2 border-b border-[#e8ede9] last:border-0 hover:bg-[#fafcfb] @min-[640px]/goods:table-row"
                                    >
                                        <td className="min-w-0 px-5 py-4 font-medium [overflow-wrap:anywhere]">
                                            <span className="mb-1 block text-xs font-normal text-[#75827c] @min-[640px]/goods:hidden">Member</span>
                                            {member.full_name}
                                            {member.id === selected.active_member_id && (
                                                <span className="ml-2 inline-block rounded bg-[#eaf1ed] px-2 py-0.5 text-xs text-[#245e4f]">
                                                    Selected
                                                </span>
                                            )}
                                        </td>
                                        <td className="min-w-0 px-5 py-4 [overflow-wrap:anywhere] capitalize">
                                            <span className="mb-1 block text-xs text-[#75827c] @min-[640px]/goods:hidden">Relationship to head</span>
                                            {member.relationship?.replaceAll('_', ' ') ?? 'Not recorded'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {selected.roster.length === 0 && (
                            <p className="border-t border-[#e8ede9] px-5 py-8 text-center text-sm text-[#75827c]">No active household members.</p>
                        )}

                        {canManage && selected.household.head_name && (
                            <Link
                                className="flex items-center gap-2 border-t border-[#e8ede9] p-4 font-medium text-[#245e4f] hover:underline sm:px-5"
                                href={goodsDistributionRoutes.member.create.url({ municipality: slug, householdId: selected.household.id })}
                            >
                                <UserPlus className="size-4 shrink-0" /> Register another person in this household
                            </Link>
                        )}
                    </section>
                </section>
            ) : (
                <RegistrationIdentityCheck
                    identity={identity}
                    onChange={(field, value) => {
                        clearErrors();
                        setData((current) => ({ ...current, [field]: value, identity_check_context: '', different_person_reason: '' }));
                    }}
                    onContinue={beginRegistration}
                    checkUrl={CheckGoodsRecipientController.url()}
                    municipalitySlug={slug}
                    canCorrect={canCorrect}
                    canRegister={canManage}
                    continuing={processing}
                    goodsDistribution
                    appearance="directory"
                    submitError={errors.identity_check_context ?? (errors as Record<string, string>).registration_check ?? Object.values(errors)[0]}
                />
            )}
        </DirectoryLayout>
    );
}
