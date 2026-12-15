import { absoluteUrl, SeoSharedData } from '@/components/Seo/PublicSeo';
import { Button } from '@/components/ui/button';
import { dayNames, displayDate, displayPeriods, FacilityDetails } from '@/Core/Types/Facility/FacilityTypes';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import PublicLayout from '@/layouts/Public/PublicLayout';
import { cn } from '@/lib/utils';
import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Clock3, Mail, MapPin, Phone, UserRound } from 'lucide-react';
import { useState } from 'react';
import AvailabilityStatus from '../Components/AvailabilityStatus';
import useFacilityRefresh from '../Components/useFacilityRefresh';

const glassPanel = 'overflow-hidden rounded-3xl border border-white/60 bg-[#fcfbf7]/95 shadow-xl shadow-black/15 backdrop-blur-xl';

function FacilityInformation({ facility }: { facility: FacilityDetails }) {
    const hasContact = Boolean(facility.address || facility.contact_name || facility.contact_phone || facility.contact_email);

    return (
        <section className={cn(glassPanel, 'min-w-0 lg:col-start-1 lg:row-start-1')} aria-label="Facility information">
            {facility.image_url && (
                <div className="border-b border-emerald-950/10 bg-emerald-950/5">
                    <img src={facility.image_url} alt={facility.name} className="block max-h-[32rem] w-full object-contain" decoding="async" />
                </div>
            )}
            {(facility.description || hasContact) && (
                <div className="divide-y divide-emerald-950/10 px-5 sm:px-7">
                    {facility.description && (
                        <section className="py-5 sm:py-6">
                            <h2 className="font-serif text-2xl leading-tight font-semibold text-emerald-950">About this facility</h2>
                            <p className="mt-3 leading-relaxed wrap-anywhere whitespace-pre-line text-stone-700">{facility.description}</p>
                        </section>
                    )}
                    {hasContact && (
                        <section className="py-5 sm:py-6">
                            <h2 className="font-serif text-2xl leading-tight font-semibold text-emerald-950">Location and contact</h2>
                            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                                {facility.address && (
                                    <div className="min-w-0 rounded-xl bg-emerald-950/4 px-4 py-3 sm:col-span-2">
                                        <dt className="flex items-center gap-2 font-semibold text-emerald-950">
                                            <MapPin className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                            Address
                                        </dt>
                                        <dd className="mt-1.5 wrap-anywhere whitespace-pre-line text-stone-700">{facility.address}</dd>
                                    </div>
                                )}
                                {facility.contact_name && (
                                    <div className="min-w-0 rounded-xl bg-emerald-950/4 px-4 py-3">
                                        <dt className="flex items-center gap-2 font-semibold text-emerald-950">
                                            <UserRound className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                            Contact person
                                        </dt>
                                        <dd className="mt-1.5 wrap-anywhere text-stone-700">{facility.contact_name}</dd>
                                    </div>
                                )}
                                {facility.contact_phone && (
                                    <div className="min-w-0 rounded-xl bg-emerald-950/4 px-4 py-3">
                                        <dt className="flex items-center gap-2 font-semibold text-emerald-950">
                                            <Phone className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                            Phone
                                        </dt>
                                        <dd className="mt-1.5 wrap-anywhere text-emerald-800">
                                            <a className="underline underline-offset-4" href={`tel:${facility.contact_phone.replace(/[^+\d]/g, '')}`}>
                                                {facility.contact_phone}
                                            </a>
                                        </dd>
                                    </div>
                                )}
                                {facility.contact_email && (
                                    <div className="min-w-0 rounded-xl bg-emerald-950/4 px-4 py-3">
                                        <dt className="flex items-center gap-2 font-semibold text-emerald-950">
                                            <Mail className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                            Email
                                        </dt>
                                        <dd className="mt-1.5 wrap-anywhere text-emerald-800">
                                            <a className="underline underline-offset-4" href={`mailto:${facility.contact_email}`}>
                                                {facility.contact_email}
                                            </a>
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        </section>
                    )}
                </div>
            )}
        </section>
    );
}

function FacilityHours({ facility }: { facility: FacilityDetails }) {
    const { availability } = facility;
    const [showAll, setShowAll] = useState(false);
    const upcoming = facility.exceptions.filter((exception) => exception.exception_date >= availability.date);
    const held = ['delayed', 'temporarily_closed', 'permanently_closed'].includes(availability.status);

    return (
        <section className={cn(glassPanel, 'min-w-0 p-5 sm:p-7 lg:row-start-1')} aria-labelledby="facility-hours-title">
            <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-900">
                    <Clock3 className="size-5" aria-hidden="true" />
                </span>
                <div>
                    <h2 id="facility-hours-title" className="font-serif text-2xl leading-tight font-semibold text-emerald-950">
                        Operating hours
                    </h2>
                    <p className="mt-1 text-sm text-stone-600">Philippine time (Asia/Manila)</p>
                </div>
            </div>

            <div className="mt-5 rounded-2xl border border-emerald-900/10 bg-white/75 p-4 wrap-anywhere sm:p-5">
                <AvailabilityStatus availability={availability} />
                {(availability.status !== 'unknown' || availability.today_periods.length > 0) && (
                    <div className="mt-4 border-t border-emerald-950/10 pt-4">
                        <h3 className="text-sm font-semibold text-emerald-950">{held ? 'Scheduled hours today (on hold)' : "Today's hours"}</h3>
                        <p className="mt-1 font-medium text-stone-800">{displayPeriods(availability.today_periods)}</p>
                    </div>
                )}
            </div>

            <section className="mt-6">
                <h3 className="text-base font-semibold text-emerald-950">Regular weekly hours</h3>
                <p className="mt-1 text-sm text-stone-600">Special hours and active closures take precedence.</p>
                <dl className="mt-3 divide-y divide-emerald-950/10">
                    {dayNames.map((name, index) => {
                        const day = facility.weekly_days.find((day) => day.day_of_week === index + 1);
                        return (
                            <div key={name} className="grid grid-cols-[minmax(5.5rem,1fr)_minmax(0,2fr)] items-baseline gap-3 py-2.5 text-sm">
                                <dt className="font-medium text-emerald-950">{name}</dt>
                                <dd className="text-right wrap-anywhere text-stone-700">
                                    {day ? (day.is_closed ? 'Closed' : displayPeriods(day.periods)) : 'Hours unavailable'}
                                </dd>
                            </div>
                        );
                    })}
                </dl>
            </section>

            <section className="mt-5 space-y-3 border-t border-emerald-950/10 pt-5">
                <h3 className="text-base font-semibold text-emerald-950">Special hours and updates</h3>
                {upcoming.length ? (
                    upcoming.slice(0, showAll ? undefined : 10).map((exception) => (
                        <article key={exception.id} className="rounded-xl border border-emerald-950/10 bg-white/75 p-3.5 wrap-anywhere">
                            <h4 className="text-sm font-semibold text-emerald-950">{displayDate(exception.exception_date)}</h4>
                            <p className="mt-1 text-sm text-stone-700">
                                {exception.notice_type === 'cancelled'
                                    ? 'Cancelled for this date'
                                    : exception.is_closed
                                      ? 'Closed all day'
                                      : displayPeriods(exception.periods)}
                            </p>
                            {exception.public_notice && <p className="mt-2 text-sm whitespace-pre-line text-stone-700">{exception.public_notice}</p>}
                        </article>
                    ))
                ) : (
                    <p className="text-sm text-stone-600">No date-specific updates announced.</p>
                )}
                {upcoming.length > 10 && !showAll && (
                    <Button type="button" variant="outline" onClick={() => setShowAll(true)}>
                        Show all updates
                    </Button>
                )}
            </section>
        </section>
    );
}

export default function FacilityShow({ facility }: { facility: FacilityDetails }) {
    const { currentMunicipality, seo } = usePage<{ currentMunicipality: Municipality; seo: SeoSharedData }>().props;
    const path = `/${currentMunicipality.slug}/facility`;
    const isGasan = currentMunicipality.slug === 'gasan-4905';
    const location = isGasan ? 'Gasan, Marinduque' : currentMunicipality.name;
    const background = facility.image_url ?? (isGasan ? '/assets/municipal-park-hero-colored.webp' : null);
    const hasDetails = Boolean(
        facility.image_url || facility.description || facility.address || facility.contact_name || facility.contact_phone || facility.contact_email,
    );
    useFacilityRefresh('facility', facility.availability);

    return (
        <PublicLayout
            title={`${facility.name} – Operating Hours in ${location}`}
            description={facility.description?.trim() || `Check opening hours, schedules, and temporary closures for ${facility.name} in ${location}.`}
            canonicalUrl={absoluteUrl(`${path}/${facility.id}`, seo.site_url)}
            imageUrl={facility.image_url ?? undefined}
        >
            <div className="relative isolate min-h-[70svh] flex-1 bg-[#123a2d]">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
                    {background && (
                        <img src={background} alt="" className="h-full w-full scale-110 object-cover object-[center_38%] opacity-75 blur-2xl" />
                    )}
                    <div className="absolute inset-0 bg-linear-to-b from-[#0c251d]/70 via-[#0e2e24]/48 to-[#0b2019]/95" />
                </div>

                <div className="mx-auto max-w-7xl px-4 pt-7 pb-12 sm:px-6 sm:pt-10 sm:pb-16 lg:px-8">
                    <Link
                        href={path}
                        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/30 bg-emerald-950/45 px-3.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-emerald-950/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                        Back to facilities
                    </Link>

                    <header className="mt-6 mb-7 text-white sm:mt-8 sm:mb-9">
                        <p className="text-sm font-semibold text-emerald-100">{facility.type.label}</p>
                        <h1 className="mt-2 font-serif text-4xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-5xl lg:text-6xl">
                            {facility.name}
                        </h1>
                        {facility.location_name && (
                            <p className="mt-3 flex items-start gap-2 text-base wrap-anywhere text-emerald-50">
                                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                                <span>{facility.location_name}</span>
                            </p>
                        )}
                    </header>

                    <div
                        className={cn('grid items-start gap-5 sm:gap-6', hasDetails ? 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : 'max-w-2xl')}
                    >
                        <FacilityHours key={facility.id} facility={facility} />
                        {hasDetails && <FacilityInformation facility={facility} />}
                    </div>
                </div>
            </div>
        </PublicLayout>
    );
}
