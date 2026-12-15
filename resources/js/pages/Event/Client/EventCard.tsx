import { ScheduleList, type Agenda } from '@/pages/Event/Schedules';
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react';
import { useState } from 'react';

export type PublicEvent = Agenda & {
    id: string;
    title: string;
    description: string;
    type: { value: string; label: string };
    location_name: string | null;
    banner_url: string | null;
};
export function EventImage({ item, full = false }: { item: PublicEvent; full?: boolean }) {
    const [failed, setFailed] = useState<string | null>(null);
    if (!item.banner_url || failed === item.banner_url) return null;
    return (
        <img
            src={item.banner_url}
            alt={'Poster ng ' + item.title}
            loading={full ? 'eager' : 'lazy'}
            onError={() => setFailed(item.banner_url)}
            className={
                full
                    ? 'mx-auto max-h-[78svh] w-full rounded-2xl bg-slate-50 object-contain'
                    : 'mt-auto aspect-[16/9] w-full bg-slate-50 object-contain'
            }
        />
    );
}
export function EventInfo({ item, compact = false }: { item: PublicEvent; compact?: boolean }) {
    return (
        <div className="space-y-2 text-sm leading-relaxed text-slate-700">
            <div className="flex gap-2.5">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
                {item.schedules.length ? <ScheduleList item={item} compact={compact} filipino /> : <span>Schedule pending</span>}
            </div>
            {item.location_name && (
                <div className="flex gap-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{item.location_name}</span>
                </div>
            )}
        </div>
    );
}
export function EventCategory({ item }: { item: PublicEvent }) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
            <span className="tracking-widest text-primary uppercase">{item.type.label}</span>
            {item.schedule_status === 'ongoing' && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-800">Kasalukuyan</span>}
            {item.schedule_status === 'past' && <span className="text-slate-500">Tapos na</span>}
        </div>
    );
}
export function EventCard({ item, home = false }: { item: PublicEvent; home?: boolean }) {
    const Heading = home ? 'h3' : 'h2';
    return (
        <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left font-sans [overflow-wrap:anywhere] shadow-sm transition-shadow hover:shadow-md">
            <div className={home ? 'space-y-3 p-4' : 'space-y-4 p-5 sm:p-6'}>
                <div className="flex items-start justify-between gap-2">
                    <EventCategory item={item} />
                    <ArrowUpRight className="size-5 shrink-0 text-slate-400 group-hover:text-primary" />
                </div>
                <Heading
                    className={
                        'font-heading leading-snug font-semibold tracking-tight text-balance text-slate-950 group-hover:text-primary ' +
                        (home ? 'text-lg' : 'text-xl sm:text-2xl')
                    }
                >
                    {item.title}
                </Heading>
                <EventInfo item={item} compact />
                {!item.banner_url && <p className="line-clamp-3 text-sm leading-6 text-slate-600">{item.description}</p>}
            </div>
            <EventImage item={item} />
        </article>
    );
}

export function EventDescription({ text }: { text: string }) {
    return (
        <>
            {text.split(/(https?:\/\/[^\s]+)/gi).map((part, index) =>
                index % 2 === 1 ? (
                    <a key={index} className="text-primary underline underline-offset-4" href={part} target="_blank" rel="noopener noreferrer">
                        {part}
                    </a>
                ) : (
                    part
                ),
            )}
        </>
    );
}
