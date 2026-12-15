import { Pagination } from '@/components/Shared/Pagination';
import PublicLayout from '@/layouts/Public/PublicLayout';
import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, MapPin } from 'lucide-react';
import '../Admin/directory.css';
import './directory-cards.css';
import EstablishmentPlaceholder from './EstablishmentPlaceholder';

type Photo = { id: number; url: string };
type Listing = {
    id: string;
    name: string;
    type: 'hotel' | 'resort';
    description: string;
    barangay_name: string;
    address: string;
    latitude: string | null;
    longitude: string | null;
    cover: Photo | null;
    gallery: Photo[];
    contact_number: string | null;
    landline: string | null;
    contact_email: string | null;
    website_url: string | null;
    facebook_url: string | null;
    booking_url: string | null;
    meta: {
        amenities?: string[];
        overnight?: { check_in_time?: string; check_out_time?: string };
        day_use?: { opening_time?: string; closing_time?: string; entrance_fee?: number | string };
    } | null;
};
type Props = {
    listing?: Listing;
    listings?: { data: Listing[]; meta: { total: number; links: { url: string | null; label: string; active: boolean }[] } };
    filters?: { search?: string; type?: string };
};
export default function Directory({ listing, listings, filters = {} }: Props) {
    const { currentMunicipality: town } = usePage<{ currentMunicipality: { slug: string; name: string } }>().props;
    const path = '/' + town.slug + '/establishments';
    const background = listing ? listing.cover?.url : town.slug === 'gasan-4905' ? '/assets/marinduque-tourism-hero.webp' : undefined;
    const scenic = Boolean(listing || background);
    const glass = scenic ? ' bg-stone-950/45! shadow-lg shadow-black/20 backdrop-blur-md' : '';
    const url = (type: string) => {
        const params = new URLSearchParams();
        if (type) params.set('type', type);
        if (filters.search) params.set('search', filters.search);
        return params.size ? path + '?' + params : path;
    };
    const title = listing?.name ?? 'Hotels & Resorts';
    const isGasanDirectory = !listing && town.slug === 'gasan-4905';
    const description = isGasanDirectory
        ? 'Discover hotels, beach resorts, and accommodations in Gasan, Marinduque. Explore places to stay, view photos, and find contact information.'
        : (listing?.description ?? `Find hotels and resorts in ${town.name}.`);
    const details = listing
        ? [
              ['Address', [listing.address, listing.barangay_name].filter(Boolean).join(', ')],
              ['Amenities', listing.meta?.amenities?.join(', ')],
              ['Check-in', listing.meta?.overnight?.check_in_time],
              ['Check-out', listing.meta?.overnight?.check_out_time],
              ['Day-use opening', listing.meta?.day_use?.opening_time],
              ['Day-use closing', listing.meta?.day_use?.closing_time],
              ['Entrance fee', listing.meta?.day_use?.entrance_fee != null ? '₱' + listing.meta.day_use.entrance_fee : null],
          ]
        : [];
    return (
        <PublicLayout
            title={isGasanDirectory ? 'Hotels and Resorts in Gasan, Marinduque' : title}
            description={description}
            imageUrl={listing?.cover?.url}
        >
            <main className={scenic ? 'est-directory est-public est-scenic relative isolate min-h-[74svh]!' : 'est-directory est-public'}>
                {background && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 max-w-none! overflow-hidden">
                        <img
                            src={background}
                            alt=""
                            className={
                                'absolute inset-0 h-full! w-full! object-cover! ' +
                                (listing ? 'scale-110 opacity-65 blur-2xl' : 'object-[62%_center] opacity-90 sm:object-center')
                            }
                        />
                        <div className="absolute inset-0 bg-linear-to-b from-stone-950/70 via-stone-950/30 to-stone-950/85" />
                    </div>
                )}
                {listing && (
                    <div className="mb-5">
                        <Link href={path} className="inline-flex items-center gap-2 font-semibold text-[var(--accent)] hover:underline">
                            <ArrowLeft size={16} aria-hidden="true" /> Hotels &amp; Resorts
                        </Link>
                    </div>
                )}
                <header>
                    <div>
                        <small>
                            {town.name} / {listing ? listing.type : 'Visitor directory'}
                        </small>
                        <h1>{title}</h1>
                        {!listing && <p className="heading-description">Find a place to stay or spend the day in {town.name}.</p>}
                    </div>
                </header>
                {listing ? (
                    <section className={'panel grid items-start gap-6 lg:grid-cols-2' + glass}>
                        <div className="min-w-0">
                            {listing.cover ? (
                                <img src={listing.cover.url} alt={listing.name} className="h-auto! max-h-[28rem] w-full! object-contain!" />
                            ) : (
                                <EstablishmentPlaceholder type={listing.type} className="aspect-video w-full rounded-lg" />
                            )}
                            {listing.gallery.length > 0 && (
                                <div className="photos">
                                    {listing.gallery.map((p, i) => (
                                        <a key={p.id} href={p.url}>
                                            <img loading="lazy" src={p.url} alt={listing.name + ' photo ' + (i + 1)} />
                                        </a>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="whitespace-pre-line">{listing.description}</p>
                            <dl>
                                {details
                                    .filter(([, value]) => value != null && value !== '')
                                    .map(([label, value]) => (
                                        <div key={label}>
                                            <dt>{label}</dt>
                                            <dd>{value}</dd>
                                        </div>
                                    ))}
                            </dl>
                            <div className="flex flex-wrap gap-4 text-[var(--accent)] underline">
                                {listing.contact_number && <a href={'tel:' + listing.contact_number}>{listing.contact_number}</a>}
                                {listing.landline && <a href={'tel:' + listing.landline.replace(/[\s().-]/g, '')}>Landline {listing.landline}</a>}
                                {listing.contact_email && <a href={'mailto:' + listing.contact_email}>{listing.contact_email}</a>}
                                {Object.entries({
                                    Website: listing.website_url,
                                    Facebook: listing.facebook_url,
                                    'Booking inquiries': listing.booking_url,
                                }).map(
                                    ([label, href]) =>
                                        href &&
                                        /^https?:\/\//i.test(href) && (
                                            <a key={label} href={href}>
                                                {label}
                                            </a>
                                        ),
                                )}
                                {listing.latitude != null && listing.longitude != null && (
                                    <a
                                        href={
                                            'https://www.google.com/maps/dir/?api=1&destination=' +
                                            encodeURIComponent(listing.latitude + ',' + listing.longitude)
                                        }
                                    >
                                        Get directions
                                    </a>
                                )}
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                        <nav className="status-tiles" aria-label="Establishment type">
                            {[
                                ['', 'All listings'],
                                ['hotel', 'Hotels'],
                                ['resort', 'Resorts'],
                            ].map(([value, label]) => (
                                <Link
                                    key={label}
                                    className={
                                        'rounded-xl border border-[var(--line)] px-4 py-3 font-semibold aria-[current=page]:border-[var(--accent)] aria-[current=page]:text-[var(--accent)]' +
                                        glass
                                    }
                                    href={url(value)}
                                    aria-current={(filters.type ?? '') === value ? 'page' : undefined}
                                >
                                    {label}
                                </Link>
                            ))}
                        </nav>
                        <form className={'filters' + glass} action={path}>
                            <h2>Search establishments</h2>
                            {filters.type && <input type="hidden" name="type" value={filters.type} />}
                            <input
                                key={filters.search}
                                name="search"
                                aria-label="Search by name"
                                placeholder="Search by name"
                                defaultValue={filters.search}
                                maxLength={255}
                            />
                            <button className="primary">Search</button>
                        </form>
                        {listings?.data.length ? (
                            <>
                                <ul className="est-listing-grid" aria-label="Hotels and resorts">
                                    {listings.data.map((listing) => (
                                        <li key={listing.id}>
                                            <Link
                                                href={path + '/' + listing.id}
                                                className={'est-listing-card' + glass}
                                                aria-labelledby={'est-title-' + listing.id}
                                            >
                                                <div className="est-listing-photo">
                                                    {listing.cover ? (
                                                        <img loading="lazy" alt="" src={listing.cover.url} />
                                                    ) : (
                                                        <EstablishmentPlaceholder type={listing.type} className="size-full" />
                                                    )}
                                                    <small>{listing.type}</small>
                                                </div>
                                                <div className="est-listing-body">
                                                    <h2 id={'est-title-' + listing.id}>{listing.name}</h2>
                                                    {listing.barangay_name && (
                                                        <p>
                                                            <MapPin size={15} aria-hidden="true" />
                                                            {listing.barangay_name}
                                                        </p>
                                                    )}
                                                    <span className="est-listing-action">
                                                        View details <ArrowRight size={16} aria-hidden="true" />
                                                    </span>
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                <Pagination links={listings.meta.links} />
                            </>
                        ) : (
                            <p>
                                {filters.search || filters.type ? 'No listings match your search.' : 'No hotels or resorts have been published yet.'}
                            </p>
                        )}
                    </>
                )}
            </main>
        </PublicLayout>
    );
}
