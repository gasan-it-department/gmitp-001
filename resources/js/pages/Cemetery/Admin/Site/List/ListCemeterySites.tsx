import { Button } from '@/components/ui/button';
import { CemeterySiteListItem } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link } from '@inertiajs/react';
import { Building2, Plus } from 'lucide-react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';
import { SiteCard } from './Components/SiteCard';

interface Props {
    municipality: MunicipalityType;
    sites: CemeterySiteListItem[];
}

export default function ListCemeterySites({ municipality, sites }: Props) {
    return (
        <AppLayout>
            <Head title="Cemetery Sites" />

            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <CemeteryWorkspaceHeading
                    area="Site inventory"
                    title="Cemetery Sites"
                    description={`Physical cemeteries managed by ${municipality.name}.`}
                >
                    <Button asChild size="lg" className="w-full bg-[#1c5b50] text-white hover:bg-[#16473e] @md:w-auto">
                        <Link href={cemetery.admin.sites.create.page.url(municipality.slug)}>
                            <Plus className="mr-2 h-4 w-4" />
                            Create Site
                        </Link>
                    </Button>
                </CemeteryWorkspaceHeading>

                {sites.length === 0 ? (
                    <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                        <Building2 className="mx-auto h-10 w-10 text-slate-400" />
                        <h2 className="mt-4 text-lg font-semibold text-slate-900">No cemetery sites yet</h2>
                        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                            Create the first physical cemetery before configuring its Sections, Blocks, and Plots.
                        </p>
                        <Button asChild size="lg" className="mt-6 bg-[#1c5b50] text-white hover:bg-[#16473e]">
                            <Link href={cemetery.admin.sites.create.page.url(municipality.slug)}>Create Cemetery Site</Link>
                        </Button>
                    </section>
                ) : (
                    <section className="grid gap-3 sm:gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3" aria-label="Cemetery sites">
                        {sites.map((site) => (
                            <SiteCard key={site.id} site={site} municipalitySlug={municipality.slug} />
                        ))}
                    </section>
                )}
            </div>
        </AppLayout>
    );
}
