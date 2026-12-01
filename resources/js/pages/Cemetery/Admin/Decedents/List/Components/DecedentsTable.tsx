import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import {
    DecedentIntermentStatusFilterValue,
    DecedentListFilters,
    DecedentListItem,
    IdentityStatusValue,
    IntermentStatusValue,
    RegistrationStatusValue,
    SelectOption,
    VitalRecordTypeValue,
} from '@/Core/Types/Cemetery/cemetery';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import AdminEmptyListItem from '@/pages/Utility/AdminEmptyListItem';
import LoadingDialog from '@/pages/Utility/LoadingDialog';
import PaginationView from '@/pages/Utility/PaginationView';
import cemetery from '@/routes/cemetery';
import { Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { openRecordFromRow } from '../../../Components/openRecordFromRow';
import DecedentsTableHeader from './DecedentsTableHeader';

interface Props {
    decedents: PaginatedResponse<DecedentListItem>;
    filters: DecedentListFilters;
    registrationStatusOptions: SelectOption<RegistrationStatusValue>[];
    identityStatusOptions: SelectOption<IdentityStatusValue>[];
    vitalRecordTypeOptions: SelectOption<VitalRecordTypeValue>[];
    intermentStatusOptions: SelectOption<DecedentIntermentStatusFilterValue>[];
}

const STATUS_PILL: Record<IntermentStatusValue, string> = {
    interred: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    pending: 'bg-amber-50 text-amber-700 ring-amber-200',
    exhumed: 'bg-slate-100 text-slate-700 ring-slate-200',
    transferred_out: 'bg-sky-50 text-sky-700 ring-sky-200',
    unassigned: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const STATUS_LABEL: Record<IntermentStatusValue, string> = {
    interred: 'Interred',
    pending: 'Pending',
    exhumed: 'Exhumed',
    transferred_out: 'Transferred Out',
    unassigned: 'Unassigned',
};

export function DecedentsTable({
    decedents,
    filters,
    registrationStatusOptions,
    identityStatusOptions,
    vitalRecordTypeOptions,
    intermentStatusOptions,
}: Props) {
    const decedentList = decedents.data;
    const { currentMunicipality } = useMunicipality();
    const profileUrl = (id: string) => cemetery.admin.decedents.profile.page.url([currentMunicipality.slug, id]);

    const [isLoading, setIsLoading] = useState(false);
    const { current_page: currentPage, last_page: lastPage, per_page: perPage, total: totalItems } = decedents.meta;
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 200);
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    };

    const visitList = (nextFilters: DecedentListFilters, page = 1) => {
        setIsLoading(true);

        router.get(
            cemetery.admin.decedents.list.page.url({
                municipality: currentMunicipality.slug,
            }),
            toQueryParams(nextFilters, page),
            {
                preserveScroll: true,
                preserveState: true,
                onFinish: () => setIsLoading(false),
            },
        );
    };

    const handlePageChange = (page: number) => {
        if (page < 1 || page > lastPage) return;

        visitList(filters, page);
    };

    const clearFilters = () => {
        visitList(
            {
                search: null,
                registration_status: null,
                identity_status: null,
                vital_record_type: null,
                interment_status: null,
                death_year: null,
                per_page: filters.per_page,
            },
            1,
        );
    };

    return (
        <div className="space-y-4">
            {/* TOOLBAR */}
            <DecedentsTableHeader
                filters={filters}
                registrationStatusOptions={registrationStatusOptions}
                identityStatusOptions={identityStatusOptions}
                vitalRecordTypeOptions={vitalRecordTypeOptions}
                intermentStatusOptions={intermentStatusOptions}
                onApply={(nextFilters) => visitList(nextFilters, 1)}
                onClear={clearFilters}
            />

            <div className="decedent-registry-cards grid gap-3" aria-label="Decedent records">
                {decedentList.length === 0 ? (
                    <section className="col-span-full rounded-xl border border-[#dce2da] bg-white p-6 text-center">
                        <h2 className="font-semibold">No matching decedent records</h2>
                        <p className="mt-1 text-sm text-[#52665c]">Try changing the filters or register a new decedent.</p>
                    </section>
                ) : (
                    decedentList.map((item) => (
                        <article
                            key={item.id}
                            className="flex min-w-0 cursor-pointer flex-col rounded-xl border border-[#dce2da] bg-white p-4 transition-colors focus-within:bg-[#edf4ef] hover:bg-[#edf4ef]"
                            onClick={(event) => openRecordFromRow(event, profileUrl(item.id))}
                        >
                            <header>
                                <p className="text-xs font-semibold tracking-wide text-[#52665c] uppercase">{item.vital_record_label}</p>
                                <h2 className="mt-1 text-base font-semibold wrap-anywhere">
                                    <Link href={profileUrl(item.id)} className="text-[#1c5b50] hover:underline focus-visible:underline">
                                        {item.full_name}
                                    </Link>
                                </h2>
                                <p className="mt-1 text-xs text-[#52665c] capitalize">
                                    {item.identity_status} / {item.life_stage ?? 'age unknown'}
                                </p>
                            </header>
                            <div className="mt-3">
                                <StatusBadges item={item} />
                            </div>
                            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#e5ebe5] pt-3 text-sm">
                                <div className="min-w-0">
                                    <dt className="text-xs text-[#52665c]">Registry No.</dt>
                                    <dd className="mt-0.5 font-mono wrap-anywhere">{item.registry_number || 'Not recorded'}</dd>
                                </div>
                                <div className="min-w-0">
                                    <dt className="text-xs text-[#52665c]">Date of Death</dt>
                                    <dd className="mt-0.5 wrap-anywhere">{item.date_of_death || 'Not recorded'}</dd>
                                </div>
                                <div className="col-span-full min-w-0">
                                    <dt className="text-xs text-[#52665c]">Plot</dt>
                                    <dd className="mt-0.5 wrap-anywhere">{item.plot_label || 'Not assigned'}</dd>
                                </div>
                            </dl>
                        </article>
                    ))
                )}
            </div>
            <div className="decedent-registry-table rounded-xl border border-[#dce2da] bg-white">
                <div className="overflow-x-auto">
                    <Table className="min-w-full">
                        <TableHeader className="bg-slate-50/70">
                            <TableRow>
                                <TableHead className="w-[5%] text-center text-[12px] font-bold">No.</TableHead>
                                <TableHead className="text-[12px] font-bold">Full Name</TableHead>
                                <TableHead className="text-[12px] font-bold">Record / Identity</TableHead>
                                <TableHead className="text-[12px] font-bold">Registry No.</TableHead>
                                <TableHead className="text-[12px] font-bold">Date of Death</TableHead>
                                <TableHead className="text-[12px] font-bold">Plot</TableHead>
                                <TableHead className="text-[12px] font-bold">Status</TableHead>
                            </TableRow>
                        </TableHeader>

                        <TableBody>
                            {decedentList.length === 0 ? (
                                <AdminEmptyListItem
                                    colSpan={7}
                                    title="No matching decedent records"
                                    message="Try changing the filters or register a new decedent."
                                />
                            ) : (
                                decedentList.map((item, index) => (
                                    <TableRow
                                        key={item.id}
                                        className="cursor-pointer transition-colors focus-within:bg-[#edf4ef] hover:bg-[#edf4ef]"
                                        onClick={(event) => openRecordFromRow(event, profileUrl(item.id))}
                                    >
                                        <TableCell className="text-center text-[13px] font-medium whitespace-nowrap">
                                            {index + 1 + (currentPage - 1) * perPage}
                                        </TableCell>
                                        <TableCell className="max-w-72 min-w-40 text-[13px] font-medium wrap-anywhere whitespace-normal">
                                            <Link href={profileUrl(item.id)} className="text-[#1c5b50] hover:underline focus-visible:underline">
                                                {item.full_name}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="text-[12px] whitespace-nowrap">
                                            <span className="block">{item.vital_record_label}</span>
                                            <span className="text-[10px] text-slate-400 uppercase">
                                                {item.identity_status} · {item.life_stage ?? 'age unknown'}
                                            </span>
                                        </TableCell>
                                        <TableCell className="max-w-40 font-mono text-[12px] wrap-anywhere whitespace-normal">
                                            {item.registry_number}
                                        </TableCell>
                                        <TableCell className="text-[12px] whitespace-nowrap">{item.date_of_death}</TableCell>
                                        <TableCell className="max-w-48 text-[12px] wrap-anywhere whitespace-normal">
                                            {item.plot_label ?? '—'}
                                        </TableCell>
                                        <TableCell className="text-[12px]">
                                            <StatusBadges item={item} stacked />
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>
            {/* PAGINATION */}
            <div className="py-2">
                {lastPage > 1 && (
                    <PaginationView
                        currentPage={currentPage}
                        totalPages={lastPage}
                        totalItems={totalItems}
                        itemsPerPage={perPage}
                        onPageChange={handlePageChange}
                    />
                )}
            </div>

            <LoadingDialog isOpen={isLoading} />

            {showScrollTop && (
                <Button
                    size="icon"
                    onClick={scrollToTop}
                    className="fixed right-6 bottom-6 z-50 h-9 w-9 rounded-full bg-gray-900 text-white shadow-lg hover:bg-gray-800"
                    aria-label="Scroll to top"
                >
                    ↑
                </Button>
            )}
        </div>
    );
}

function StatusBadges({ item, stacked = false }: { item: DecedentListItem; stacked?: boolean }) {
    const registrationTone =
        item.registration_status_tone === 'emerald'
            ? 'bg-emerald-50 text-emerald-700'
            : item.registration_status_tone === 'amber'
              ? 'bg-amber-50 text-amber-700'
              : 'bg-slate-100 text-slate-700';
    return (
        <div className={stacked ? 'flex flex-col items-start gap-1' : 'flex flex-wrap gap-1.5'}>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${registrationTone}`}>{item.registration_status_label}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_PILL[item.interment_status]}`}>
                {STATUS_LABEL[item.interment_status]}
            </span>
        </div>
    );
}

function toQueryParams(filters: DecedentListFilters, page: number): Record<string, string | number> {
    const params: Record<string, string | number> = {};

    if (page > 1) params.page = page;
    if (filters.search) params.search = filters.search;
    if (filters.registration_status) params.registration_status = filters.registration_status;
    if (filters.identity_status) params.identity_status = filters.identity_status;
    if (filters.vital_record_type) params.vital_record_type = filters.vital_record_type;
    if (filters.interment_status) params.interment_status = filters.interment_status;
    if (filters.death_year) params.death_year = filters.death_year;
    if (filters.per_page && filters.per_page !== 10) params.per_page = filters.per_page;

    return params;
}
