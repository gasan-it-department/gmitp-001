import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import { EventCard, type PublicEvent } from '@/pages/Event/Client/EventCard';
import event from '@/routes/event';
import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { ViewEventDetails } from './ViewEventDetails';
export default function EventsCalendarUi({ events }: { events: PaginatedResponse<PublicEvent> }) {
    const [selected, setSelected] = useState<PublicEvent | null>(null);
    const { currentMunicipality } = useMunicipality();
    return (
        <section className="min-w-0 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
                <h2 className="font-heading text-2xl font-semibold tracking-tight">Mga Kaganapan</h2>
                <Link
                    className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    href={event.index.url(currentMunicipality.slug)}
                >
                    Tingnan lahat <ArrowRight className="size-4" />
                </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {events.data.slice(0, 5).map((item) => (
                    <div key={item.id} className="relative min-w-0">
                        <EventCard item={item} home />
                        <button
                            type="button"
                            aria-label={'Tingnan ang ' + item.title}
                            aria-haspopup="dialog"
                            onClick={() => setSelected(item)}
                            className="absolute inset-0 cursor-pointer rounded-2xl focus-visible:ring-2 focus-visible:ring-primary"
                        />
                    </div>
                ))}
                {!events.data.length && <p className="py-6 text-center text-sm text-muted-foreground">Wala pang mga kaganapan.</p>}
            </div>
            <ViewEventDetails data={selected} isOpen={!!selected} onClose={() => setSelected(null)} />
        </section>
    );
}
