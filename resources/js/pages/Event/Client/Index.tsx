import { absoluteUrl, SeoSharedData } from '@/components/Seo/PublicSeo';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import PublicLayout from '@/layouts/Public/PublicLayout';
import { ScheduleList } from '@/pages/Event/Schedules';
import eventRoute from '@/routes/event';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin, { DateClickArg } from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import { Link, usePage } from '@inertiajs/react';
import { addDays, format, parse, parseISO } from 'date-fns';
import { CalendarDays, List } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EventCard, type PublicEvent } from './EventCard';

type PaginationLink = { url: string | null; label: string; active: boolean };

interface Props {
    events: {
        data: PublicEvent[];
        links?: PaginationLink[];
        meta?: { links: PaginationLink[]; last_page: number; from: number; to: number; total: number };
    };
}

const colors: Record<string, string> = { festival: '#7e22ce', community: '#047857', government: '#1d4ed8', holiday: '#be123c' };
export default function EventClientIndex({ events }: Props) {
    const { currentMunicipality, seo } = usePage<{ currentMunicipality: Municipality; seo: SeoSharedData }>().props;
    const slug = currentMunicipality.slug;
    const eventsUrl = absoluteUrl(`/${slug}/event`, seo.site_url);

    const list = useMemo(() => events?.data ?? [], [events?.data]);
    const [calendar, setCalendar] = useState(false);
    const meta = events?.meta;

    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);

    const calendarEvents = useMemo(
        () =>
            list.flatMap((e) =>
                e.schedules.map((row, index) => {
                    const color = colors[e.type.value] ?? '#475569';
                    return {
                        id: e.id + '-' + index,
                        title: e.title,
                        allDay: row.is_all_day,
                        start: row.is_all_day ? row.start_date : row.start_date + 'T' + row.start_time,
                        end: row.is_all_day
                            ? format(addDays(parseISO(row.end_date), 1), 'yyyy-MM-dd')
                            : row.end_time
                              ? row.end_date + 'T' + row.end_time
                              : undefined,
                        backgroundColor: color,
                        borderColor: color,
                        textColor: '#ffffff',
                        extendedProps: { type: e.type.value },
                    };
                }),
            ),
        [list],
    );

    const eventsOnSelectedDate = useMemo(() => {
        if (!selectedDate) return [];
        return list.filter((e) => e.schedules.some((row) => selectedDate >= row.start_date && selectedDate <= row.end_date));
    }, [list, selectedDate]);

    const handleDateClick = (info: DateClickArg) => {
        setSelectedDate(info.dateStr);
        setDialogOpen(true);
    };

    const selectedDateLabel = selectedDate ? format(parse(selectedDate, 'yyyy-MM-dd', new Date()), 'EEEE, MMMM d, yyyy') : '';

    return (
        <PublicLayout
            title="Events and Activities"
            description={`Discover upcoming festivals, government activities, and community events in ${currentMunicipality.name}, Marinduque.`}
            structuredData={{
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                    {
                        '@type': 'ListItem',
                        position: 1,
                        name: 'Home',
                        item: absoluteUrl(`/${slug}/home`, seo.site_url),
                    },
                    { '@type': 'ListItem', position: 2, name: 'Events', item: eventsUrl },
                ],
            }}
        >
            <div className="mx-auto max-w-6xl px-4 py-7 font-sans sm:px-6 sm:py-12">
                <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
                    <div>
                        <p className="mb-2 text-xs font-bold tracking-widest text-primary uppercase">{currentMunicipality.name}, Marinduque</p>
                        <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance text-slate-950 sm:text-4xl">
                            Mga Kaganapan at Aktibidad
                        </h1>
                    </div>
                    <div className="inline-flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto" role="group" aria-label="Paraan ng pagtingin">
                        {[false, true].map((value) => {
                            const Icon = value ? CalendarDays : List;
                            return (
                                <button
                                    key={String(value)}
                                    type="button"
                                    aria-pressed={value === calendar}
                                    onClick={() => setCalendar(value)}
                                    className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-primary aria-pressed:shadow-sm"
                                >
                                    <Icon className="size-4" />
                                    {value ? 'Kalendaryo' : 'Listahan'}
                                </button>
                            );
                        })}
                    </div>
                </header>
                {calendar ? (
                    <section className="min-w-0 rounded-2xl border bg-white p-2 text-xs sm:p-5 sm:text-sm [&_.fc-toolbar]:flex-wrap [&_.fc-toolbar]:gap-2 [&_.fc-toolbar-title]:text-base sm:[&_.fc-toolbar-title]:text-xl">
                        <FullCalendar
                            plugins={[dayGridPlugin, interactionPlugin]}
                            initialView="dayGridMonth"
                            events={calendarEvents}
                            eventClick={(info) => {
                                setSelectedDate(info.event.startStr.slice(0, 10));
                                setDialogOpen(true);
                            }}
                            dateClick={handleDateClick}
                            height="auto"
                            headerToolbar={{
                                left: 'prev,next',
                                center: 'title',
                                right: 'today',
                            }}
                            dayMaxEvents={3}
                            eventDisplay="block"
                            fixedWeekCount={false}
                        />
                        {meta && meta.last_page > 1 && <p className="mt-3 text-xs text-slate-600">Mga iskedyul mula sa pahinang ito lamang.</p>}
                    </section>
                ) : list.length ? (
                    <div className="grid items-start gap-5 md:grid-cols-2 lg:gap-7">
                        {list.map((item) => (
                            <Link
                                key={item.id}
                                className="min-w-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-primary"
                                href={eventRoute.show.url({ municipality: slug, event: item.id })}
                            >
                                <EventCard item={item} />
                            </Link>
                        ))}
                    </div>
                ) : (
                    <p className="rounded-xl border border-dashed py-14 text-center text-slate-600">Wala pang mga kaganapan.</p>
                )}
                {meta && meta.last_page > 1 && (
                    <div className="mt-10 space-y-4 pt-4">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {meta.links.map((link, idx) => {
                                const label = link.label.replace('&laquo;', '‹').replace('&raquo;', '›').replace('Previous', '').replace('Next', '');

                                if (!link.url) {
                                    return (
                                        <span
                                            key={idx}
                                            className="flex h-10 min-w-[40px] items-center justify-center rounded-xl bg-slate-50 px-3 text-xs font-bold text-slate-300"
                                            dangerouslySetInnerHTML={{ __html: label }}
                                        />
                                    );
                                }
                                return (
                                    <Link
                                        key={idx}
                                        href={link.url}
                                        preserveState={calendar}
                                        className={`flex h-10 min-w-[40px] items-center justify-center rounded-xl px-3 text-xs font-bold transition-all ${
                                            link.active
                                                ? 'bg-primary text-white shadow-md shadow-primary/20'
                                                : 'border-2 border-slate-100 bg-white text-slate-600 hover:border-primary/30 hover:text-primary'
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: label }}
                                    />
                                );
                            })}
                        </div>
                        <p className="text-center text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                            Ipinapakita ang {meta.from} hanggang {meta.to} ng {meta.total} kaganapan
                        </p>
                    </div>
                )}
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto rounded-2xl border-none shadow-2xl sm:border">
                    <DialogHeader className="space-y-3 pb-4">
                        <DialogTitle className="text-xl font-black text-slate-900">{selectedDateLabel}</DialogTitle>
                        <DialogDescription className="text-sm font-medium text-slate-500">
                            {eventsOnSelectedDate.length > 0
                                ? `${eventsOnSelectedDate.length} kaganapan sa araw na ito.`
                                : 'Walang nakatakdang kaganapan para sa petsang ito.'}
                        </DialogDescription>
                    </DialogHeader>

                    {eventsOnSelectedDate.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                            <CalendarDays className="mb-3 h-10 w-10 text-slate-200" />
                            <p className="text-sm font-bold text-slate-400">Magandang araw! Magpahinga muna.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {eventsOnSelectedDate.map((e) => (
                                <Link
                                    key={e.id}
                                    href={eventRoute.show.url({ municipality: slug, event: e.id })}
                                    className="block space-y-2 rounded-xl border p-4 text-sm [overflow-wrap:anywhere] hover:bg-slate-50"
                                >
                                    <strong className="font-heading text-base">{e.title}</strong>
                                    <ScheduleList item={e} date={selectedDate} filipino />
                                    {e.location_name && <span className="block text-slate-600">{e.location_name}</span>}
                                </Link>
                            ))}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </PublicLayout>
    );
}
