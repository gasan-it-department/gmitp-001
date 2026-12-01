import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import { Head, Link } from '@inertiajs/react';
import { ArrowRight, ClipboardList, FileWarning, History, Map, ReceiptText } from 'lucide-react';
import { CemeteryWorkspaceHeading } from '../Components/CemeteryWorkspaceHeading';

interface Props {
    municipality: MunicipalityType;
}

export default function Index({ municipality }: Props) {
    const reports = [
        {
            title: 'Lease Expiry',
            description: 'Expired, expiring soon, and occupied plots without an active responsible person.',
            href: `/${municipality.slug}/cemetery/admin/reports/leases`,
            icon: ReceiptText,
        },
        {
            title: 'Plot Inventory',
            description: 'Plot status, capacity, occupancy, and square-meter inventory by site, section, and block.',
            href: `/${municipality.slug}/cemetery/admin/reports/plots`,
            icon: Map,
        },
        {
            title: 'Missing Documents',
            description: 'Verified records with pending death certificates, burial permits, and related requirements.',
            href: `/${municipality.slug}/cemetery/admin/reports/missing-documents`,
            icon: FileWarning,
        },
        {
            title: 'Interment Lifecycle',
            description: 'Active, moved, exhumed, transferred-out, and voided interment history.',
            href: `/${municipality.slug}/cemetery/admin/reports/interments`,
            icon: History,
        },
    ];

    return (
        <AppLayout>
            <Head title="Cemetery Reports" />

            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <CemeteryWorkspaceHeading
                    area="Reports"
                    title="Cemetery Reports"
                    description="Review cemetery records, plots, documents, and leases in one place."
                />

                <section aria-label="Available reports" className="grid gap-3 sm:gap-4 @2xl:grid-cols-2">
                    {reports.map((report) => {
                        const Icon = report.icon;

                        return (
                            <Link
                                key={report.title}
                                href={report.href}
                                className="group flex items-start gap-3 rounded-xl border border-[#dce2da] bg-white p-4 transition-colors hover:border-[#8db6a8] hover:bg-[#edf4ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c5b50] sm:p-5"
                            >
                                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#e8f1ec] text-[#1c5b50]">
                                    <Icon size={20} aria-hidden="true" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h2 className="font-semibold group-hover:underline">{report.title}</h2>
                                    <p className="mt-1 text-sm text-[#52665c]">{report.description}</p>
                                </div>
                                <ArrowRight size={16} aria-hidden="true" className="mt-1 shrink-0 text-[#1c5b50]" />
                            </Link>
                        );
                    })}
                </section>

                <aside className="flex items-start gap-3 rounded-xl border border-[#dce2da] bg-[#edf4ef] p-4 text-sm">
                    <ClipboardList size={20} aria-hidden="true" className="shrink-0 text-[#1c5b50]" />
                    <p>Apply filters in a report before exporting. Excel includes all matching records, not just the current page.</p>
                </aside>
            </div>
        </AppLayout>
    );
}
