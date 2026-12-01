import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    CemeterySectionListItem,
    CemeterySiteListItem,
    IntermentListFilters,
    IntermentListItem,
    PlotInventoryCounts,
    PlotListFilters,
    PlotListItem,
    PlotStatusOption,
    PlotTypeValue,
    SelectOption,
} from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import AppLayout from '@/layouts/App/AppLayout';
import cemetery from '@/routes/cemetery';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { IntermentsTable } from './Components/IntermentsTable';
import { InventoryStats } from './Components/InventoryStats';
import { LayoutManager } from './Components/LayoutManager';
import { PlotInventoryTable } from './Components/PlotInventoryTable';
import { SiteHeader } from './Components/SiteHeader';

interface Props {
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
    layout: CemeterySectionListItem[];
    interments: PaginatedResponse<IntermentListItem>;
    interment_filters: IntermentListFilters;
    plots: PaginatedResponse<PlotListItem>;
    filters: PlotListFilters;
    status_options: PlotStatusOption[];
    type_options: SelectOption<PlotTypeValue>[];
    inventory_counts: PlotInventoryCounts;
}

export default function CemeterySiteWorkspace({
    municipality,
    site,
    layout,
    interments,
    interment_filters,
    plots,
    filters,
    status_options,
    type_options,
    inventory_counts,
}: Props) {
    const initialTab = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
    const [tab, setTab] = useState(initialTab ?? 'layout');

    return (
        <AppLayout>
            <Head title={site.name} />

            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <Link
                    href={cemetery.admin.sites.list.page.url(municipality.slug)}
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#1c5b50] hover:underline"
                >
                    <ArrowLeft size={16} />
                    Back to cemetery sites
                </Link>

                <SiteHeader site={site} municipality={municipality} />
                <Tabs value={tab} onValueChange={setTab} className="min-w-0 space-y-4">
                    <TabsList
                        aria-label="Site workspace"
                        className="grid h-auto w-full grid-cols-2 gap-1 border border-[#dce2da] bg-white @md:w-fit @md:grid-cols-4"
                    >
                        {['Overview', 'Layout', 'Plots', 'Interments'].map((label) => (
                            <TabsTrigger
                                key={label}
                                value={label.toLowerCase()}
                                className="min-h-11 data-[state=active]:bg-[#e8f1ec] data-[state=active]:text-[#183e37]"
                            >
                                {label}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    <TabsContent value="overview" className="space-y-4">
                        <InventoryStats sectionsCount={site.sections_count} inventoryCounts={inventory_counts} />
                        <div className="rounded-xl border border-[#dce2da] bg-white p-4 text-sm text-[#52665c]">
                            This overview summarizes the physical cemetery inventory. Use the Layout tab to configure Sections, Blocks, and bulk Plot
                            creation.
                        </div>
                    </TabsContent>

                    <TabsContent value="layout">
                        <LayoutManager
                            site={site}
                            layout={layout}
                            municipalitySlug={municipality.slug}
                            typeOptions={type_options}
                            onViewPlots={() => setTab('plots')}
                        />
                    </TabsContent>

                    <TabsContent value="plots" className="space-y-4">
                        <InventoryStats sectionsCount={site.sections_count} inventoryCounts={inventory_counts} />
                        <PlotInventoryTable
                            plots={plots}
                            filters={filters}
                            statusOptions={status_options}
                            typeOptions={type_options}
                            layout={layout}
                            municipalitySlug={municipality.slug}
                            siteId={site.id}
                        />
                    </TabsContent>

                    <TabsContent value="interments">
                        <IntermentsTable
                            interments={interments}
                            filters={interment_filters}
                            layout={layout}
                            municipalitySlug={municipality.slug}
                            siteId={site.id}
                            siteActive={site.status === 'active'}
                        />
                    </TabsContent>
                </Tabs>
            </div>
        </AppLayout>
    );
}
