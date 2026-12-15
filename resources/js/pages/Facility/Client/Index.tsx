import { absoluteUrl, SeoSharedData } from '@/components/Seo/PublicSeo';
import { Pagination } from '@/components/Shared/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { displayPeriods, FacilityPagination, FacilitySummary, Option } from '@/Core/Types/Facility/FacilityTypes';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import PublicLayout from '@/layouts/Public/PublicLayout';
import { cn } from '@/lib/utils';
import { Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, Building2, Clock3, MapPin, Search, SearchX } from 'lucide-react';
import AvailabilityStatus from '../Components/AvailabilityStatus';
import useFacilityRefresh from '../Components/useFacilityRefresh';

function FacilityCard({ facility, href }: { facility: FacilitySummary; href: string }) {
    const { availability } = facility;
    const location = facility.location_name || facility.address;

    return (
        <li className="min-w-0">
            <Link
                href={href}
                aria-labelledby={`facility-title-${facility.id} facility-link-${facility.id}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition-shadow hover:border-emerald-700/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
            >
                <div className="relative grid aspect-video place-items-center overflow-hidden bg-linear-to-br from-emerald-50 to-emerald-100/70 text-emerald-700">
                    <Building2 className="size-12 opacity-50" aria-hidden="true" />
                    {facility.image_url && (
                        <img
                            src={facility.image_url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
                        />
                    )}
                    <span className="absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-950 shadow-sm">
                        {facility.type.label}
                    </span>
                </div>

                <div className="flex flex-1 flex-col gap-4 p-5">
                    <div>
                        <h3
                            id={`facility-title-${facility.id}`}
                            className="font-serif text-2xl leading-tight font-semibold wrap-anywhere text-stone-900"
                        >
                            {facility.name}
                        </h3>
                        {location && (
                            <p className="mt-2 flex items-start gap-2 text-sm wrap-anywhere text-stone-600">
                                <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                <span>{location}</span>
                            </p>
                        )}
                    </div>

                    <AvailabilityStatus availability={availability} compact />

                    <div className="mt-auto">
                        {availability.status !== 'unknown' && (
                            <div className="flex items-start gap-2 rounded-xl bg-stone-100/80 px-3 py-2.5 text-sm text-stone-700">
                                <Clock3 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                                <p>
                                    <span className="block font-semibold text-stone-900">Today's scheduled hours</span>
                                    {displayPeriods(availability.today_periods)}
                                </p>
                            </div>
                        )}

                        <div
                            id={`facility-link-${facility.id}`}
                            className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3 text-sm font-semibold text-emerald-800"
                        >
                            <span className="group-hover:underline group-focus-visible:underline">View hours and updates</span>
                            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                        </div>
                    </div>
                </div>
            </Link>
        </li>
    );
}

export default function Facilities({
    facilities,
    filters,
    types,
}: {
    facilities: FacilityPagination<FacilitySummary>;
    filters: { search?: string; type?: string };
    types: Option[];
}) {
    const { currentMunicipality, seo } = usePage<{ currentMunicipality: Municipality; seo: SeoSharedData }>().props;
    const path = `/${currentMunicipality.slug}/facility`;
    const isGasan = currentMunicipality.slug === 'gasan-4905';
    const activeType = filters.type ?? '';
    const hasFilters = Boolean(filters.search || activeType);
    const typeOptions = [{ value: '', label: 'All facilities' }, ...types];
    const nearest = [...facilities.data].sort((a, b) => a.availability.next_refresh_at.localeCompare(b.availability.next_refresh_at))[0]
        ?.availability;

    useFacilityRefresh('facilities', nearest);

    return (
        <PublicLayout
            title={isGasan ? 'Public Facilities in Gasan, Marinduque – Operating Hours & Schedules' : 'Public Facilities & Operating Hours'}
            description={
                isGasan
                    ? 'Explore public facilities in Gasan, Marinduque. Check opening hours, operating schedules, temporary closures, and updates for municipal parks and recreational facilities.'
                    : `Operating hours and updates for public facilities in ${currentMunicipality.name}.`
            }
            canonicalUrl={absoluteUrl(path, seo.site_url)}
        >
            <div className="flex-1 bg-stone-50">
                <header className="relative isolate overflow-hidden bg-[#faf4dd] text-emerald-950">
                    {isGasan && (
                        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-48 md:top-0 md:h-auto">
                            <img
                                src="/assets/municipal-park-hero-colored.webp"
                                alt=""
                                fetchPriority="high"
                                className="h-full w-full object-cover object-[right_56%]"
                            />
                            <div className="absolute inset-0 bg-linear-to-b from-[#faf4dd] to-transparent to-40% md:bg-linear-to-r md:from-20% md:via-[#faf4dd]/90 md:via-37% md:to-65%" />
                        </div>
                    )}
                    <div
                        className={cn('mx-auto max-w-7xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14 md:pb-24 lg:px-8', isGasan && 'max-md:pb-52')}
                    >
                        <p className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                            <MapPin className="size-4 shrink-0" aria-hidden="true" />
                            {currentMunicipality.name}
                        </p>
                        <h1 className="mt-3 font-serif text-4xl leading-tight font-semibold tracking-tight sm:text-5xl lg:text-6xl">
                            Public Facilities
                        </h1>
                        <p className="mt-3 max-w-md text-base leading-relaxed text-emerald-950 sm:text-lg">
                            Find a place to visit, check today's hours, and see any changes before you go.
                        </p>
                    </div>
                </header>

                <div className="relative mx-auto -mt-10 max-w-7xl px-4 pb-12 sm:px-6 sm:pb-16 lg:px-8">
                    <section aria-label="Find a facility" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
                        <form
                            className="flex flex-wrap gap-2.5 sm:flex-nowrap"
                            action={path}
                            onSubmit={(event) => {
                                event.preventDefault();
                                const search = String(new FormData(event.currentTarget).get('search') ?? '').trim();
                                router.get(
                                    path,
                                    { search: search || undefined, type: activeType || undefined },
                                    { preserveState: true, preserveScroll: true },
                                );
                            }}
                        >
                            {activeType && <input type="hidden" name="type" value={activeType} />}
                            <div className="relative w-full min-w-0 sm:flex-1">
                                <Search
                                    className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-500"
                                    aria-hidden="true"
                                />
                                <Input
                                    key={filters.search ?? ''}
                                    name="search"
                                    type="search"
                                    aria-label="Search facilities"
                                    placeholder="Search by name or location"
                                    defaultValue={filters.search ?? ''}
                                    maxLength={255}
                                    className="h-11 rounded-xl border-stone-300 bg-stone-50 pl-11 text-stone-950 placeholder:text-stone-500 focus-visible:border-emerald-700 focus-visible:ring-emerald-700/30"
                                />
                            </div>
                            <Button type="submit" className="h-11 flex-1 rounded-xl bg-emerald-800 px-6 text-white hover:bg-emerald-900 sm:flex-none">
                                Search
                            </Button>
                            {hasFilters && (
                                <Button asChild variant="outline" className="h-11 flex-1 rounded-xl border-stone-300 text-stone-700 sm:flex-none">
                                    <Link href={path} preserveScroll>
                                        Clear filters
                                    </Link>
                                </Button>
                            )}
                        </form>

                        <nav aria-label="Facility type" className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
                            {typeOptions.map(({ value, label }) => (
                                <Link
                                    key={value}
                                    href={path}
                                    data={{ search: filters.search || undefined, type: value || undefined }}
                                    preserveScroll
                                    aria-current={activeType === value ? 'page' : undefined}
                                    className={cn(
                                        'inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700',
                                        activeType === value
                                            ? 'border-emerald-800 bg-emerald-800 text-white'
                                            : 'border-stone-200 bg-white text-stone-700 hover:border-emerald-700 hover:text-emerald-900',
                                    )}
                                >
                                    {label}
                                </Link>
                            ))}
                        </nav>
                    </section>

                    <section aria-labelledby="facility-results-title" className="mt-8">
                        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h2 id="facility-results-title" className="font-serif text-2xl font-semibold text-stone-900 sm:text-3xl">
                                {hasFilters ? 'Matching facilities' : 'Explore facilities'}
                            </h2>
                            <p className="text-sm text-stone-600">All hours are in Philippine time.</p>
                        </div>

                        {facilities.data.length ? (
                            <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                                {facilities.data.map((facility) => (
                                    <FacilityCard key={facility.id} facility={facility} href={`${path}/${facility.id}`} />
                                ))}
                            </ul>
                        ) : (
                            <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center">
                                <SearchX className="mx-auto mb-3 size-7 text-emerald-700" aria-hidden="true" />
                                <p className="font-semibold text-stone-900">
                                    {hasFilters ? 'No facilities match your filters.' : 'No public facilities are listed yet.'}
                                </p>
                                {hasFilters && <p className="mt-1 text-sm text-stone-600">Try a different name, location, or facility type.</p>}
                            </div>
                        )}
                        <Pagination links={facilities.meta?.links} />
                    </section>
                </div>
            </div>
        </PublicLayout>
    );
}
