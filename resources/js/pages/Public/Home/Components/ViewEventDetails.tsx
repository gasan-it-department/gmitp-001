import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import { EventCategory, EventDescription, EventImage, EventInfo, type PublicEvent } from '@/pages/Event/Client/EventCard';
import event from '@/routes/event';
import { Link } from '@inertiajs/react';
import { ArrowUpRight } from 'lucide-react';
export function ViewEventDetails({ data, isOpen, onClose }: { data: PublicEvent | null; isOpen: boolean; onClose: () => void }) {
    const { currentMunicipality } = useMunicipality();
    if (!data) return null;
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                aria-describedby={undefined}
                className="max-h-[90dvh] grid-cols-1 overflow-y-auto rounded-2xl p-5 font-sans [overflow-wrap:anywhere] sm:max-w-2xl sm:p-7"
            >
                <div className="pr-8">
                    <EventCategory item={data} />
                </div>
                <DialogTitle className="font-heading text-2xl leading-tight tracking-tight sm:text-3xl">{data.title}</DialogTitle>
                <EventInfo item={data} />
                <EventImage item={data} full />
                <p className="leading-7 whitespace-pre-wrap text-slate-700">
                    <EventDescription text={data.description} />
                </p>
                <Link
                    className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
                    href={event.show.url({ municipality: currentMunicipality.slug, event: data.id })}
                >
                    Buksan ang kaganapan <ArrowUpRight className="size-4" />
                </Link>
            </DialogContent>
        </Dialog>
    );
}
