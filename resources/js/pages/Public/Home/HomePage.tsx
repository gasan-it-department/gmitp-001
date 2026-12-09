import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import { absoluteUrl, SeoSharedData } from '@/components/Seo/PublicSeo';
import PublicLayout from '@/layouts/Public/PublicLayout';
import { usePage } from '@inertiajs/react';
import { ArrowDown, CalendarDays, Megaphone } from 'lucide-react';
import ActionCenterUi from './Components/ActionCenterForm/ActionCenterCard';
import Carousel from './Components/Carousel';
import EventsCalendarUi from './Components/EventsCalendarUi';
import FeaturedEstablishments, { type FeaturedEstablishment } from './Components/FeaturedEstablishments';
import FeedbackUi from './Components/FeedbackForm/FeedbackFormCard';
import GeneralAnnouncementUi from './Components/GeneralAnnouncementUi';
import InformationDashboard from './Components/InformationDashboard';
import Report from './Components/ReportForm/ReportFormCard';

const municipalUpdateLinks = [
    { href: '#home-announcements', label: 'Mga Anunsyo', icon: Megaphone },
    { href: '#home-events', label: 'Mga Kaganapan', icon: CalendarDays },
];

// Define Props
interface HomePageProps {
    announcements: PaginatedResponse<any>;
    events: any;
    featuredEstablishments: FeaturedEstablishment[];
}

export default function HomePage({ announcements, events, featuredEstablishments = [] }: HomePageProps) {
    const { currentMunicipality, seo } = usePage<{ currentMunicipality: Municipality; seo: SeoSharedData }>().props;
    const homeUrl = absoluteUrl(`/${currentMunicipality.slug}/home`, seo.site_url);
    const organizationSchema = {
        '@context': 'https://schema.org',
        '@type': 'GovernmentOrganization',
        name: `Municipality of ${currentMunicipality.name}`,
        url: homeUrl,
        image: seo.default_image,
        address: {
            '@type': 'PostalAddress',
            addressLocality: currentMunicipality.name,
            addressRegion: 'Marinduque',
            postalCode: currentMunicipality.zip_code,
            addressCountry: 'PH',
        },
    };

    return (
        <PublicLayout
            title={`Municipality of ${currentMunicipality.name}`}
            description={`Official citizen portal of the Municipality of ${currentMunicipality.name}, Marinduque. Access municipal services, announcements, events, and public information online.`}
            canonicalUrl={homeUrl}
            structuredData={organizationSchema}
        >
            <div className="bg-background">
                <h1 className="sr-only">Official Citizen Portal of the Municipality of {currentMunicipality.name}</h1>
                {/* --- ALPHA TEST NOTICE --- */}
                {/* <div className="relative z-20 bg-amber-500 px-4 py-3 text-white shadow-sm">
                    <div className="mx-auto flex max-w-screen-xl items-center justify-center gap-3 text-center">
                        <AlertTriangle className="h-5 w-5 shrink-0 animate-pulse" />
                        <div className="flex flex-col items-center gap-0.5 sm:flex-row sm:gap-2">
                            <span className="text-xs font-black tracking-widest uppercase sm:text-sm">Pagsusuri ng Alpha System</span>
                            <span className="hidden h-4 w-px bg-white/40 sm:block" />
                            <span className="text-[10px] leading-tight font-medium text-white/90 sm:text-xs">
                                Ang portal na ito ay kasalukuyang binubuo. I-report ang anumang bug o error. ({Utility().getCurrentWebsiteVersion()})
                            </span>
                        </div>
                    </div>
                </div> */}

                <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
                    <div className="overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5">
                        <Carousel slides={currentMunicipality.settings?.banner_urls} />
                    </div>
                </div>

                <div className="mx-auto max-w-7xl space-y-8 px-4 pt-3 pb-10 sm:space-y-10 sm:px-6 lg:px-8">
                    <section
                        aria-labelledby="home-services-title"
                        className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center lg:gap-10"
                    >
                        <div className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-linear-to-br from-white via-white to-slate-100 p-5 sm:p-7 lg:self-stretch">
                            <h2
                                id="home-services-title"
                                className="font-georgia text-[clamp(1.7rem,2.9vw,2.5rem)] leading-[1.12] font-medium tracking-tight text-balance text-slate-950"
                            >
                                Mga Pangunahing Serbisyo
                            </h2>
                            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600 sm:text-base">
                                Magpadala ng feedback, humingi ng tulong sa Action Center, o mag-ulat ng isyu sa komunidad.
                            </p>
                            <nav aria-label="Mga anunsyo at kaganapan" className="mt-5 grid grid-cols-2 gap-2.5">
                                {municipalUpdateLinks.map(({ href, label, icon: Icon }) => (
                                    <a
                                        key={href}
                                        href={href}
                                        className="group flex min-h-12 min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs leading-tight font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 sm:text-sm"
                                    >
                                        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-700">
                                            <Icon size={14} aria-hidden="true" />
                                        </span>
                                        {label}
                                        <ArrowDown size={14} className="ml-auto hidden shrink-0 text-slate-500 xl:block" aria-hidden="true" />
                                    </a>
                                ))}
                            </nav>
                        </div>
                        <div className="grid gap-3" data-home-services>
                            <FeedbackUi />
                            <ActionCenterUi />
                            <Report />
                        </div>
                    </section>

                    {currentMunicipality.slug === 'gasan-4905' && (
                        <FeaturedEstablishments municipality={currentMunicipality.slug} listings={featuredEstablishments} />
                    )}

                    <InformationDashboard />

                    {/* Announcements & Events Section */}
                    <div className="grid grid-cols-1 gap-6 rounded-xl border border-border/70 bg-background/80 p-4 shadow-sm shadow-primary/5 backdrop-blur lg:grid-cols-12 lg:p-5">
                        <div id="home-announcements" className="scroll-mt-20 lg:col-span-8">
                            <GeneralAnnouncementUi announcements={announcements} />
                        </div>
                        <div id="home-events" className="scroll-mt-20 rounded-lg border border-primary/10 bg-primary/[0.03] lg:col-span-4">
                            <EventsCalendarUi events={events} />
                        </div>
                    </div>
                </div>
            </div>
        </PublicLayout>
    );
}
