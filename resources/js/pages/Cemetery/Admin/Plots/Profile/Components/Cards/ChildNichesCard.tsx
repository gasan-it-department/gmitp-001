import { CemeterySiteListItem, PlotProfile as PlotProfileType } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import { Boxes } from 'lucide-react';
import { AddNicheSlotsDialog } from '../Dialogs/AddNicheSlotsDialog';
import { EmptyState, profileCard, profileCardTitle, toneClasses } from '../Helpers';

export function ChildNichesCard({ plot, municipality, site }: { plot: PlotProfileType; municipality: MunicipalityType; site: CemeterySiteListItem }) {
    const tiers = new Map<string, Map<string, typeof plot.child_niches>>();
    const showRows = plot.child_niches.some((slot) => slot.row && slot.row !== 'R1');
    for (const slot of plot.child_niches) {
        const tier = slot.tier_label ? 'Tier ' + slot.tier_label : 'Unspecified tier';
        const row = slot.row?.replace(/^R(\d+)$/, 'Row $1') || 'Unspecified row';
        const rows = tiers.get(tier) ?? new Map<string, typeof plot.child_niches>();
        if (!tiers.has(tier)) tiers.set(tier, rows);
        if (!rows.has(row)) rows.set(row, []);
        rows.get(row)!.push(slot);
    }

    return (
        <section className={profileCard}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className={profileCardTitle}>Child Niches</h2>
                    <p className="text-sm text-slate-500">This row is an apartment container. Interments must target one of its niche rows.</p>
                </div>
                <AddNicheSlotsDialog plot={plot} municipality={municipality} site={site} />
            </div>
            {plot.child_niches.length === 0 ? (
                <EmptyState icon={<Boxes size={20} />} text="No child niches are registered under this container." />
            ) : (
                <div className="space-y-6">
                    {Array.from(tiers, ([tier, rows]) => (
                        <section key={tier} className="space-y-3">
                            <h3 className="font-semibold text-[#183e37]">{tier}</h3>
                            {Array.from(rows, ([row, niches]) => (
                                <div key={row}>
                                    {showRows && <h4 className="mb-2 text-sm font-medium">{row}</h4>}
                                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                                        {niches.map((niche) => (
                                            <Link
                                                key={niche.id}
                                                href={niche.profile_url}
                                                className="min-w-0 rounded-lg border border-[#dce2da] bg-[#f5f6f1] p-3 transition hover:border-[#1c5b50] hover:bg-[#edf4ef]"
                                            >
                                                <div className="text-sm font-semibold wrap-anywhere text-[#183e37]">{niche.slot_label}</div>
                                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                    <span
                                                        className={cn(
                                                            'rounded-full px-2 py-0.5 font-medium ring-1 ring-inset',
                                                            toneClasses[niche.status_tone ?? 'slate'],
                                                        )}
                                                    >
                                                        {niche.status_label ?? '-'}
                                                    </span>
                                                    <span className="text-slate-500">{niche.occupancy_label}</span>
                                                </div>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </section>
                    ))}
                </div>
            )}
        </section>
    );
}
