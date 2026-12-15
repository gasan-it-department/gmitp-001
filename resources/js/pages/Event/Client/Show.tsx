import { absoluteUrl, SeoSharedData, summarizeText } from '@/components/Seo/PublicSeo';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import PublicLayout from '@/layouts/Public/PublicLayout';
import type { Agenda } from '@/pages/Event/Schedules';
import eventRoute from '@/routes/event';
import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { EventCategory, EventDescription, EventImage, EventInfo } from './EventCard';
type EnumOption = { value: string; label: string };

interface EventDetail {
    id: string;
    title: string;
    description: string;
    type: EnumOption;
    is_published: boolean;
    schedules: Agenda['schedules'];
    schedule_index: number;
    schedule_status: Agenda['schedule_status'];
    start_datetime: string | null;
    end_datetime: string | null;
    start_datetime_iso: string | null;
    end_datetime_iso: string | null;
    location_name: string | null;
    created_at: string | null;
    banner_url: string | null;
}

interface Props {
    event: EventDetail;
}

export default function EventClientShow({ event }: Props) {
    const { currentMunicipality, seo } = usePage<{ currentMunicipality: Municipality; seo: SeoSharedData }>().props;
    const slug = currentMunicipality.slug;
    const canonicalUrl = absoluteUrl(eventRoute.show.url({ municipality: slug, event: event.id }), seo.site_url);
    const description = summarizeText(event.description);

    return (
        <PublicLayout
            title={event.title}
            description={description}
            canonicalUrl={canonicalUrl}
            imageUrl={event.banner_url || undefined}
            structuredData={[
                {
                    '@context': 'https://schema.org',
                    '@type': 'Event',
                    name: event.title,
                    description,
                    image: [absoluteUrl(event.banner_url || seo.default_image, seo.site_url)],
                    startDate: event.start_datetime_iso,
                    ...(event.end_datetime_iso ? { endDate: event.end_datetime_iso } : {}),
                    eventStatus: 'https://schema.org/EventScheduled',
                    url: canonicalUrl,
                    ...(event.location_name
                        ? {
                              eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
                              location: {
                                  '@type': 'Place',
                                  name: event.location_name,
                                  address: {
                                      '@type': 'PostalAddress',
                                      addressLocality: currentMunicipality.name,
                                      addressRegion: 'Marinduque',
                                      addressCountry: 'PH',
                                  },
                              },
                          }
                        : {}),
                    organizer: {
                        '@type': 'GovernmentOrganization',
                        name: `Municipality of ${currentMunicipality.name}`,
                        url: absoluteUrl(`/${slug}/home`, seo.site_url),
                    },
                },
                {
                    '@context': 'https://schema.org',
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        {
                            '@type': 'ListItem',
                            position: 1,
                            name: 'Home',
                            item: absoluteUrl(`/${slug}/home`, seo.site_url),
                        },
                        {
                            '@type': 'ListItem',
                            position: 2,
                            name: 'Events',
                            item: absoluteUrl(`/${slug}/event`, seo.site_url),
                        },
                        { '@type': 'ListItem', position: 3, name: event.title, item: canonicalUrl },
                    ],
                },
            ]}
        >
            <article className="mx-auto max-w-4xl px-4 pt-4 pb-16 font-sans [overflow-wrap:anywhere] sm:px-8 sm:pt-8">
                <Link
                    className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline"
                    href={eventRoute.index.url(slug)}
                >
                    <ArrowLeft className="size-4" />
                    Lahat ng kaganapan
                </Link>
                <header className="space-y-5 pb-6">
                    <EventCategory item={event} />
                    <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance text-slate-950 sm:text-5xl">
                        {event.title}
                    </h1>
                    <div className="rounded-xl border-l-4 border-primary bg-primary/5 p-4 sm:p-5">
                        <EventInfo item={event} />
                    </div>
                </header>
                <EventImage item={event} full />
                <div className="mx-auto mt-7 max-w-[68ch] text-base leading-8 whitespace-pre-wrap text-slate-700 sm:text-lg sm:leading-9">
                    <EventDescription text={event.description} />
                </div>
            </article>
        </PublicLayout>
    );
}
