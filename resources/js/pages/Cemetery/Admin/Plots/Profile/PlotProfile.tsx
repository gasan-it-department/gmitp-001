import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    CemeterySiteListItem,
    PlotOccupancyModeValue,
    PlotProfile as PlotProfileType,
    PlotStatusOption,
    PlotTypeValue,
    SelectOption,
} from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import AppLayout from '@/layouts/App/AppLayout';
import { cn } from '@/lib/utils';
import cemetery from '@/routes/cemetery';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Map, MapPin, Settings2, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';
import { ActiveLeaseCard } from './Components/Cards/ActiveLeaseCard';
import { ActivityCard } from './Components/Cards/ActivityCard';
import { ChildNichesCard } from './Components/Cards/ChildNichesCard';
import { CurrentIntermentsCard, type PlotIntermentEntry } from './Components/Cards/CurrentIntermentsCard';
import { DetailsCard } from './Components/Cards/DetailsCard';
import { IntermentHistoryCard } from './Components/Cards/IntermentHistoryCard';
import { ChangeOccupancyDialog } from './Components/Dialogs/ChangeOccupancyDialog';
import { ChangeStatusDialog } from './Components/Dialogs/ChangeStatusDialog';
import { DeletePlotDialog } from './Components/Dialogs/DeletePlotDialog';
import { Pill, Stat, toneClasses } from './Components/Helpers';

interface Props {
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
    plot: PlotProfileType;
    can_view_documents: boolean;
    can_manage_map: boolean;
    has_map_pin: boolean;
    record_interment: PlotIntermentEntry | null;
    type_options: SelectOption<PlotTypeValue>[];
    status_options: PlotStatusOption[];
    occupancy_mode_options: SelectOption<Extract<PlotOccupancyModeValue, 'single' | 'shared'>>[];
}

export default function PlotProfile({
    municipality,
    site,
    plot,
    can_view_documents,
    can_manage_map,
    has_map_pin,
    record_interment,
    type_options,
    status_options,
    occupancy_mode_options,
}: Props) {
    const isApartment = Boolean(plot.parent_plot_id) || plot.occupancy_mode === 'slotted';
    const mapUrl = `/${municipality.slug}/cemetery/admin/sites/${site.id}/map?plot=${plot.id}${can_manage_map ? '&mode=edit-pin' : ''}`;
    const mapLabel = can_manage_map
        ? has_map_pin
            ? isApartment
                ? 'Edit apartment pin'
                : 'Edit plot pin'
            : isApartment
              ? 'Map apartment'
              : 'Map this plot'
        : 'View on Map';
    const canEditDetails = plot.type !== 'apartment_niche' && plot.parent_plot_id === null && plot.occupancy_mode !== 'slotted';
    const canEditOccupancy = plot.occupancy_mode === 'single' || plot.occupancy_mode === 'shared';
    const canEditStatus = canEditOccupancy && plot.active_interments_count === 0;
    const canManageLease = plot.occupancy_mode !== 'slotted';
    const canDelete = plot.can_delete;
    const [action, setAction] = useState<'occupancy' | 'status' | 'delete' | null>(null);

    const showManageDropdown = canEditOccupancy || canEditStatus || canDelete;
    const location = [site.name, plot.block?.section?.name ?? 'No section', plot.block?.name ?? 'No block'].join(' / ');

    return (
        <AppLayout>
            <Head title={plot.slot_label} />
            <div className="cemetery-workspace">
                <div className="mx-auto w-full max-w-[1800px] space-y-4 sm:space-y-6">
                    <Link
                        href={`${cemetery.admin.sites.workspace.page.url({
                            municipality: municipality.slug,
                            cemetery_site_id: site.id,
                        })}?tab=plots`}
                        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#1c5b50] hover:underline"
                    >
                        <ArrowLeft size={16} />
                        Back to plot inventory
                    </Link>

                    <section className="overflow-hidden rounded-xl border border-[#dce2da] bg-white">
                        <div className="flex flex-wrap items-start justify-between gap-4 bg-[#edf4ef] p-4 sm:p-6">
                            <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#dceae1] text-[#1c5b50] sm:size-14">
                                    <MapPin size={24} aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                    <CemeteryWorkspaceHeading area="Plot profile" title={plot.slot_label} description={location} />
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <Pill>{plot.type_label ?? 'Unclassified'}</Pill>
                                        <Pill>{plot.occupancy_mode_label ?? 'No occupancy mode'}</Pill>
                                        {plot.status_label && (
                                            <span
                                                className={cn(
                                                    'rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
                                                    toneClasses[plot.status_tone ?? 'slate'],
                                                )}
                                            >
                                                {plot.status_label}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex w-full flex-wrap gap-2 @lg:w-auto">
                                <Button asChild className="min-h-11 flex-1 bg-[#1c5b50] text-white hover:bg-[#16473e] @lg:flex-none">
                                    <Link href={mapUrl}>
                                        <Map aria-hidden="true" />
                                        {mapLabel}
                                    </Link>
                                </Button>
                                {showManageDropdown && (
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                className="min-h-11 flex-1 border-[#dce2da] text-[#1c5b50] hover:bg-[#f5f6f1] @lg:flex-none"
                                            >
                                                <Settings2 aria-hidden="true" />
                                                Manage Plot
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent align="end" className="w-56 max-w-[calc(100vw-1rem)] space-y-1 border-[#dce2da] p-2">
                                            <p className="px-2 py-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Actions</p>
                                            {canEditOccupancy && (
                                                <Button
                                                    variant="outline"
                                                    className="w-full justify-start text-left font-normal"
                                                    onClick={() => setAction('occupancy')}
                                                >
                                                    <Users size={16} className="mr-2" />
                                                    Change Occupancy
                                                </Button>
                                            )}
                                            {canEditStatus && (
                                                <Button
                                                    variant="outline"
                                                    className="w-full justify-start text-left font-normal"
                                                    onClick={() => setAction('status')}
                                                >
                                                    <Settings2 size={16} className="mr-2" />
                                                    Change Status
                                                </Button>
                                            )}
                                            {canDelete && (
                                                <Button
                                                    variant="outline"
                                                    className="w-full justify-start text-left font-normal text-red-600 hover:bg-red-50 hover:text-red-700"
                                                    onClick={() => setAction('delete')}
                                                >
                                                    <Trash2 size={16} className="mr-2" />
                                                    Delete Plot
                                                </Button>
                                            )}
                                        </PopoverContent>
                                    </Popover>
                                )}
                            </div>
                        </div>

                        <ChangeOccupancyDialog
                            municipality={municipality}
                            site={site}
                            plot={plot}
                            occupancyModeOptions={occupancy_mode_options}
                            open={action === 'occupancy'}
                            onOpenChange={(open) => {
                                if (!open) setAction(null);
                            }}
                        />
                        <ChangeStatusDialog
                            municipality={municipality}
                            site={site}
                            plot={plot}
                            statusOptions={status_options}
                            open={action === 'status'}
                            onOpenChange={(open) => {
                                if (!open) setAction(null);
                            }}
                        />
                        <DeletePlotDialog
                            municipality={municipality}
                            site={site}
                            plot={plot}
                            open={action === 'delete'}
                            onOpenChange={(open) => {
                                if (!open) setAction(null);
                            }}
                        />

                        <div className="grid grid-cols-2 gap-px border-t border-[#dce2da] bg-[#dce2da] @xl:grid-cols-4">
                            <Stat label="Occupancy" value={plot.occupancy_label} />
                            <Stat label="Capacity" value={String(plot.capacity)} />
                            <Stat label="Area" value={formatArea(plot.area_sqm)} />
                            <Stat label="Can Still Accept" value={plot.occupancy_mode === 'shared' ? String(plot.available_capacity) : '-'} />
                        </div>
                    </section>

                    <div className="grid gap-4 sm:gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] @min-[64rem]:items-start">
                        <div className="min-w-0 space-y-4 sm:space-y-6">
                            <ActiveLeaseCard plot={plot} municipality={municipality} site={site} canManageLease={canManageLease} />
                            <DetailsCard
                                plot={plot}
                                municipality={municipality}
                                site={site}
                                typeOptions={type_options}
                                canEditDetails={canEditDetails}
                            />
                            {plot.occupancy_mode === 'slotted' ? (
                                <ChildNichesCard plot={plot} municipality={municipality} site={site} />
                            ) : (
                                <>
                                    <CurrentIntermentsCard plot={plot} municipality={municipality} recordInterment={record_interment} />
                                    <IntermentHistoryCard plot={plot} municipality={municipality.slug} canViewDocuments={can_view_documents} />
                                </>
                            )}
                        </div>
                        <ActivityCard plot={plot} />
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

function formatArea(value: string | number | null): string | null {
    if (value === null || value === '') {
        return null;
    }

    return `${Number(value).toFixed(2)} sqm`;
}
