import { Info } from 'lucide-react';
import type { WalkingGraph } from '../Admin/Maps/walking-network';
import type { Background, Place } from './LocatorMap';
import type { CemeteryOverview } from './locator-overview';

export function hasLocatorMap(place: Place | null, walking?: WalkingGraph | null, overview?: CemeteryOverview, images: Background[] = []): boolean {
    return Boolean(
        place?.points.length ||
            walking?.walkways.length ||
            walking?.markers.some(({ kind }) => kind !== 'junction') ||
            (overview && (overview.boundary.length >= 3 || overview.sections.some(({ points }) => points.length) || overview.pins.length)) ||
            images.length,
    );
}

export function LocationText({ place: p }: { place: Place }) {
    const areaOnly = p.precision.endsWith(' area only');
    const needsLocationNotice = p.precision === 'Not mapped' || areaOnly;

    return (
        <>
            <strong>{p.name}</strong>
            <p>{[p.birth && 'Born ' + p.birth, p.death && 'Died ' + p.death].filter(Boolean).join(' · ')}</p>
            <p>{[p.site, p.section, p.block, p.apartment, p.plot].filter(Boolean).join(' / ')}</p>
            {needsLocationNotice ? (
                <div
                    role="note"
                    aria-label="Map accuracy"
                    className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950"
                >
                    <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                        <p className="font-semibold">Exact location not yet mapped.</p>
                        <p className="mt-1">
                            {areaOnly
                                ? `${p.precision}. The map shows the general area, not the exact grave.`
                                : 'Ask the Cemetery Office for help finding the grave using the burial details above.'}
                        </p>
                    </div>
                </div>
            ) : (
                <p className="font-medium text-teal-800">
                    {p.precision}
                    {p.precision === 'Apartment location' && ' · Use the niche label to find the compartment.'}
                </p>
            )}
        </>
    );
}
