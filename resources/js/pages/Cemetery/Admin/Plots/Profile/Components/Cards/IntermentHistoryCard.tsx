import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlotProfileIntermentHistoryItem, PlotProfile as PlotProfileType } from '@/Core/Types/Cemetery/cemetery';
import { Link } from '@inertiajs/react';
import { History } from 'lucide-react';
import { ViewClosureAuthorization } from '../../../../Interments/Components/ViewClosureAuthorization';
import { Detail, EmptyState, formatDate, profileCard, profileCardTitle } from '../Helpers';

function Destination({ interment }: { interment: PlotProfileIntermentHistoryItem }) {
    return interment.destination_plot_profile_url ? (
        <Link href={interment.destination_plot_profile_url} className="font-medium text-[#1c5b50] hover:underline">
            {interment.destination_plot_label}
        </Link>
    ) : (
        (interment.transfer_destination ?? '-')
    );
}

function HistoryReason({ interment }: { interment: PlotProfileIntermentHistoryItem }) {
    return (
        <div className="space-y-1 wrap-anywhere">
            <div>{interment.void_reason ?? interment.end_reason ?? '-'}</div>
            {interment.permit_reference && <div className="text-xs text-[#52665c]">Permit: {interment.permit_reference}</div>}
            {interment.end_notes && <div className="text-xs text-[#52665c]">{interment.end_notes}</div>}
        </div>
    );
}

export function IntermentHistoryCard({
    plot,
    municipality,
    canViewDocuments,
}: {
    plot: PlotProfileType;
    municipality: string;
    canViewDocuments: boolean;
}) {
    const authorizationButton = (interment: PlotProfileIntermentHistoryItem) =>
        canViewDocuments &&
        !interment.voided_at &&
        interment.ended_at &&
        (interment.end_type === 'exhumed' || interment.end_type === 'transferred_out') ? (
            <div className="mt-2">
                <ViewClosureAuthorization municipality={municipality} intermentId={interment.id} />
            </div>
        ) : null;

    return (
        <section className={profileCard}>
            <div className="mb-4">
                <h2 className={profileCardTitle}>Interment History</h2>
                <p className="text-sm text-slate-500">Past interments that used this plot but no longer count as current occupancy.</p>
            </div>

            {plot.interment_history.length === 0 ? (
                <EmptyState icon={<History size={20} />} text="No past interments are recorded for this plot." />
            ) : (
                <>
                    <div className="grid gap-3 @min-[64rem]:hidden">
                        {plot.interment_history.map((interment) => (
                            <article key={interment.id} className="min-w-0 rounded-lg border border-[#dce2da] p-3">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                    <Link
                                        href={interment.decedent_profile_url}
                                        className="font-semibold wrap-anywhere text-[#1c5b50] hover:underline"
                                    >
                                        {interment.decedent_name}
                                    </Link>
                                    <span className="rounded-full bg-[#edf4ef] px-2.5 py-1 text-xs font-semibold text-[#1c5b50]">
                                        {interment.status_label}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <Detail label="Interred" value={formatDate(interment.interment_date)} />
                                    <Detail label="Ended / Voided" value={formatDate(interment.voided_at ?? interment.ended_at)} />
                                    <div className="col-span-2">
                                        <Detail label="Moved To" value={<Destination interment={interment} />} />
                                    </div>
                                    <div className="col-span-2">
                                        <Detail label="Reason" value={<HistoryReason interment={interment} />} />
                                    </div>
                                </div>
                                {authorizationButton(interment)}
                            </article>
                        ))}
                    </div>
                    <div className="hidden overflow-hidden rounded-lg border border-[#dce2da] @min-[64rem]:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Decedent</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Interred</TableHead>
                                    <TableHead>Ended / Voided</TableHead>
                                    <TableHead>Moved To</TableHead>
                                    <TableHead>Reason</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {plot.interment_history.map((interment) => (
                                    <TableRow key={interment.id}>
                                        <TableCell>
                                            <Link href={interment.decedent_profile_url} className="font-medium text-emerald-700 hover:underline">
                                                {interment.decedent_name}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{interment.status_label}</TableCell>
                                        <TableCell>{formatDate(interment.interment_date)}</TableCell>
                                        <TableCell>{formatDate(interment.voided_at ?? interment.ended_at)}</TableCell>
                                        <TableCell>
                                            <Destination interment={interment} />
                                        </TableCell>
                                        <TableCell>
                                            <HistoryReason interment={interment} />
                                            {authorizationButton(interment)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
        </section>
    );
}
