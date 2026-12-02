import { Button } from '@/components/ui/button';
import { CemeterySiteListItem } from '@/Core/Types/Cemetery/cemetery';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Building2, MapPin, UserCheck } from 'lucide-react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';

interface DecedentSummary {
    id: string;
    display_name: string;
    record_type: string | null;
    identity_status: string | null;
    date_of_death: string | null;
}

interface Props {
    decedent: DecedentSummary;
    sites: CemeterySiteListItem[];
}

export default function AssignDecedent({ decedent, sites }: Props) {
    const { currentMunicipality } = usePage<{ currentMunicipality: Municipality }>().props;
    const municipality = currentMunicipality.slug;

    return (
        <AppLayout>
            <Head title="Choose Cemetery Site" />

            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <CemeteryWorkspaceHeading
                    area="Interments"
                    title="Choose Cemetery Site"
                    description="Select a cemetery first, then choose an available plot or niche on the next screen."
                >
                    <Button asChild variant="outline" className="h-11 border-[#cbd8cf] bg-white hover:bg-[#edf4ef]">
                        <Link href={cemetery.admin.decedents.profile.page.url([municipality, decedent.id])}>
                            <ArrowLeft aria-hidden="true" />
                            Back to profile
                        </Link>
                    </Button>
                </CemeteryWorkspaceHeading>

                <section
                    aria-labelledby="assignment-decedent"
                    className="flex items-start gap-3 rounded-xl border border-[#dce2da] bg-[#edf4ef] p-3 sm:p-5"
                >
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-[#1c5b50]">
                        <UserCheck size={20} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 wrap-anywhere">
                        <h2 id="assignment-decedent" className="text-xs font-semibold text-[#52665c]">
                            Selected decedent
                        </h2>
                        <p className="mt-1 text-lg font-semibold">{decedent.display_name}</p>
                        <p className="mt-1 text-sm text-[#52665c]">
                            {[
                                decedent.record_type?.replaceAll('_', ' ').toUpperCase(),
                                decedent.identity_status?.replaceAll('_', ' ').toUpperCase(),
                                `Date of death: ${decedent.date_of_death ?? 'Not recorded'}`,
                            ]
                                .filter(Boolean)
                                .join(' / ')}
                        </p>
                    </div>
                </section>

                <section aria-labelledby="assignment-sites" className="space-y-3">
                    <h2 id="assignment-sites" className="font-semibold">
                        Active cemetery sites
                    </h2>
                    {sites.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#cbd8cf] bg-white p-4 text-sm sm:p-5">
                            <p className="font-semibold">No active cemetery sites</p>
                            <p className="mt-1 text-[#52665c]">Create or reactivate a site before assigning this decedent to a plot.</p>
                        </div>
                    ) : (
                        <ul className="grid gap-3 sm:gap-4 @2xl:grid-cols-2">
                            {sites.map((site) => (
                                <li key={site.id} className="min-w-0">
                                    <Link
                                        href={cemetery.admin.sites.interments.create.page.url(
                                            { municipality, cemetery_site_id: site.id },
                                            { query: { decedent_id: decedent.id } },
                                        )}
                                        className="group flex h-full flex-col gap-4 rounded-xl border border-[#dce2da] bg-white p-3 transition-colors hover:border-[#8db6a8] hover:bg-[#f5faf6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c5b50] sm:p-5"
                                    >
                                        <div className="flex items-start gap-3">
                                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#e8f1ec] text-[#1c5b50]">
                                                <Building2 size={20} aria-hidden="true" />
                                            </span>
                                            <div className="min-w-0 wrap-anywhere">
                                                <h3 className="font-semibold">{site.name}</h3>
                                                <p className="mt-1 flex items-start gap-1.5 text-sm text-[#52665c]">
                                                    <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                                                    <span className="min-w-0">
                                                        {[site.street_name, site.barangay_name].filter(Boolean).join(', ') || 'No address recorded'}
                                                    </span>
                                                </p>
                                                <p className="mt-2 text-xs text-[#52665c]">
                                                    {site.sections_count} {site.sections_count === 1 ? 'section' : 'sections'} configured
                                                </p>
                                            </div>
                                        </div>
                                        <span className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#1c5b50] px-3 py-2 text-center text-sm font-medium text-white group-hover:bg-[#16473e]">
                                            Continue to Interment
                                            <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
