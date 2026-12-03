import { Button } from '@/components/ui/button';
import {
    DecedentIntermentStatusFilterValue,
    DecedentListFilters,
    DecedentListItem,
    IdentityStatusValue,
    RegistrationStatusValue,
    SelectOption,
    VitalRecordTypeValue,
} from '@/Core/Types/Cemetery/cemetery';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link, usePage } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { DecedentWorkspaceHeading } from '../Components/DecedentWorkspaceHeading';
import { DecedentsTable } from './Components/DecedentsTable';

interface Props {
    decedents: PaginatedResponse<DecedentListItem>;
    summary: { total: number; awaiting_plot: number; interred: number };
    filters: DecedentListFilters;
    registration_status_options: SelectOption<RegistrationStatusValue>[];
    identity_status_options: SelectOption<IdentityStatusValue>[];
    vital_record_type_options: SelectOption<VitalRecordTypeValue>[];
    interment_status_options: SelectOption<DecedentIntermentStatusFilterValue>[];
}

export default function ListDecedents({
    decedents,
    summary,
    filters,
    registration_status_options,
    identity_status_options,
    vital_record_type_options,
    interment_status_options,
}: Props) {
    const { currentMunicipality } = usePage<{ currentMunicipality: Municipality }>().props;
    const hasFilters = Boolean(
        filters.search ||
            filters.registration_status ||
            filters.identity_status ||
            filters.vital_record_type ||
            filters.interment_status ||
            filters.death_year,
    );

    return (
        <AppLayout>
            <Head title="Decedents Registry" />

            <div className="decedent-workspace space-y-4 sm:space-y-6">
                <DecedentWorkspaceHeading title="Decedents Registry" description="Manage and track decedent records and interments.">
                    <Button asChild size="lg" className="w-full bg-[#1c5b50] text-white hover:bg-[#16473e] sm:w-auto">
                        <Link href={cemetery.admin.decedents.create.page.url({ municipality: currentMunicipality.slug })}>
                            <Plus aria-hidden="true" /> New Decedent
                        </Link>
                    </Button>
                </DecedentWorkspaceHeading>

                <section aria-label="Registry summary" className="space-y-2">
                    <div className="grid grid-cols-2 gap-2 sm:gap-3 @lg:grid-cols-3">
                        <StatCard label="Total Records" value={summary.total} tone="teal" />
                        <StatCard label="Awaiting Plot" value={summary.awaiting_plot} tone="amber" />
                        <StatCard label="Currently Interred" value={summary.interred} tone="emerald" />
                    </div>
                    {hasFilters && <p className="text-sm text-[#52665c]">Counts reflect the current search and filters across all pages.</p>}
                </section>

                <DecedentsTable
                    decedents={decedents}
                    filters={filters}
                    registrationStatusOptions={registration_status_options}
                    identityStatusOptions={identity_status_options}
                    vitalRecordTypeOptions={vital_record_type_options}
                    intermentStatusOptions={interment_status_options}
                />
            </div>
        </AppLayout>
    );
}

interface StatCardProps {
    label: string;
    value: number | string;
    tone: 'teal' | 'amber' | 'emerald';
}

const toneClasses: Record<StatCardProps['tone'], string> = {
    teal: 'text-[#1c5b50]',
    amber: 'text-amber-800',
    emerald: 'text-emerald-700',
};

function StatCard({ label, value, tone }: StatCardProps) {
    return (
        <div className={`min-w-0 rounded-xl border border-[#dce2da] bg-white p-3 sm:p-4 ${toneClasses[tone]}`}>
            <p className="text-xs font-medium tracking-wide uppercase">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
        </div>
    );
}
