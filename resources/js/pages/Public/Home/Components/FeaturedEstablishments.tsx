import { Link } from '@inertiajs/react';
import { ArrowRight, Building2, MapPin } from 'lucide-react';

export type FeaturedEstablishment = {
    id: string;
    type: 'hotel' | 'resort';
    name: string;
    barangay_name: string | null;
    cover_url: string | null;
};

export default function FeaturedEstablishments({ municipality, listings }: { municipality: string; listings: FeaturedEstablishment[] }) {
    const directory = `/${municipality}/establishments`;

    return (
        <section
            aria-labelledby="home-establishments-title"
            className="relative isolate overflow-hidden rounded-2xl border border-stone-900/20 bg-stone-950 p-5 text-orange-50 sm:p-8"
        >
            <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-cover bg-center"
                style={{ backgroundImage: "url('/assets/marinduque-tourism-hero.webp')" }}
            />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-br from-stone-950/90 via-stone-950/60 to-stone-950/75" />

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 id="home-establishments-title" className="font-georgia text-2xl leading-tight font-medium sm:text-3xl">
                        Hotels &amp; Resorts
                    </h2>
                    <p className="mt-1 text-sm text-orange-50/90">Find a place to stay or spend the day in Gasan.</p>
                </div>
                <Link
                    href={directory}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-orange-200/45 bg-stone-950/45 px-4 text-sm font-semibold text-orange-100 backdrop-blur-sm hover:bg-stone-950/75 focus-visible:ring-2 focus-visible:ring-orange-200"
                >
                    Browse listings <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </div>

            {listings.length > 0 && (
                <ul
                    aria-label="Featured hotels and resorts"
                    className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3 sm:gap-4"
                >
                    {listings.map((listing) => (
                        <li key={listing.id} className="min-w-0">
                            <Link
                                href={`${directory}/${listing.id}`}
                                className="group relative isolate flex aspect-[5/4] max-w-76 flex-col justify-between overflow-hidden rounded-xl border border-orange-50/30 bg-stone-900/60 p-3.5 backdrop-blur-sm transition-colors hover:border-orange-200 focus-visible:ring-2 focus-visible:ring-orange-200"
                            >
                                {listing.cover_url ? (
                                    <img
                                        src={listing.cover_url}
                                        alt=""
                                        loading="lazy"
                                        className="absolute inset-0 -z-20 size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
                                    />
                                ) : (
                                    <Building2
                                        className="absolute top-1/2 left-1/2 -z-20 size-10 -translate-1/2 text-orange-100/60"
                                        aria-hidden="true"
                                    />
                                )}
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 -z-10 bg-linear-to-t from-stone-950 via-stone-950/25 to-stone-950/25"
                                />
                                <span className="self-start rounded-full border border-orange-50/35 bg-stone-950/75 px-2.5 py-1 text-xs font-medium text-orange-100 capitalize">
                                    {listing.type}
                                </span>
                                <div className="flex items-end justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="font-serif text-xl leading-tight wrap-anywhere">{listing.name}</h3>
                                        {listing.barangay_name && (
                                            <p className="mt-1 flex items-baseline gap-1 text-xs wrap-anywhere text-orange-50/90">
                                                <MapPin size={13} className="shrink-0 self-center" aria-hidden="true" />
                                                {listing.barangay_name}
                                            </p>
                                        )}
                                    </div>
                                    <ArrowRight size={17} className="shrink-0 text-orange-200" aria-hidden="true" />
                                </div>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
