import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import Utility from '@/pages/Utility/Utility';
import { Link } from '@inertiajs/react';
import { SiFacebook } from 'react-icons/si';

function PhoneLink({ number }: { number: string }) {
    const digits = number.replace(/[^\d+]/g, '');
    if (!/^\+?\d+$/.test(digits) || /[,;/]/.test(number)) return <span>{number}</span>;

    return <a href={`tel:${digits}`} className="hover:underline">{number}</a>;
}

export default function Footer() {
    const { currentMunicipality, contact, hotlines, logoUrl } = useMunicipality();
    const facebook = contact?.facebook_url?.trim();
    const accent = contact?.primary_color_hex?.replace(/^#/, '');
    const appVersion = Utility().getCurrentWebsiteVersion();

    return (
        <footer className="bg-primary px-6 py-12 text-primary-foreground sm:px-8 border-t-[6px] border-primary-foreground/10">
            <div className="mx-auto flex max-w-screen-xl flex-col gap-12 px-4">
                
                {/* 1. Main Content Columns */}
                <div className="flex flex-col gap-10 md:flex-row md:justify-between">
                    
                    {/* COLUMN 1: SOCIAL MEDIA & CONTACT */}
                    <div className="flex flex-1 flex-col items-start space-y-6">
                        <div className="space-y-2">
                            <div className="flex items-center gap-3">
                                {logoUrl && <img src={logoUrl} alt={currentMunicipality.name} className="size-11 rounded-full object-contain" />}
                                <span className="text-lg font-black uppercase tracking-widest">Connect With Us</span>
                            </div>
                            <div className="h-1 w-12 rounded-full bg-primary-foreground/30" style={{ backgroundColor: accent ? `#${accent}` : undefined }} />
                        </div>
                        
                        {facebook && /^https?:\/\//i.test(facebook) && (
                            <a href={facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"
                                className="flex size-10 items-center justify-center rounded-xl bg-primary-foreground/10 hover:bg-primary-foreground hover:text-primary">
                                <SiFacebook className="size-5" />
                            </a>
                        )}

                        <div className="flex min-w-0 flex-col gap-2 text-sm font-medium break-words text-primary-foreground/80">
                            {currentMunicipality?.slug === 'gasan-4905' && (
                                <p>Municipal Hall, Barangay Dos,<br />Gasan, Marinduque, Philippines {currentMunicipality.zip_code}</p>
                            )}
                            {contact?.contact_email && (
                                <a className="break-all hover:underline" href={`mailto:${contact.contact_email}`}>{contact.contact_email}</a>
                            )}
                            {contact?.trunkline_phone && <PhoneLink number={contact.trunkline_phone} />}
                            {contact?.office_hours && <p className="whitespace-pre-line">Office hours: {contact.office_hours}</p>}
                        </div>
                    </div>

                    {/* COLUMN 2: NATIONAL AGENCIES */}
                    <div className="flex flex-1 flex-col items-start space-y-6">
                        <div className="space-y-2">
                            <span className="text-lg font-black uppercase tracking-widest">Partners</span>
                            <div className="h-1 w-12 bg-primary-foreground/30 rounded-full" />
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                            {/* Standard Logos */}
                            {[
                                { src: "/assets/republika_ng_pilipinas.png", alt: "Republic of the Philippines" },
                                { src: "/assets/dilg_logo.png", alt: "DILG" },
                                { src: "/assets/pnp_logo.png", alt: "PNP" },
                            ].map((logo, idx) => (
                                <div key={idx} className="flex h-16 w-16 items-center justify-center rounded-full bg-white p-2 shadow-md transition-transform hover:scale-105">
                                    <img src={logo.src} alt={logo.alt} className="h-full w-full object-contain" />
                                </div>
                            ))}
                        </div>
                        
                        {/* Bagong Pilipinas (Original Color) */}
                        <div className="mt-2 transition-transform hover:scale-105">
                             <img
                                src="/assets/bagong_pilipinas_logo.png"
                                alt="Bagong Pilipinas Logo"
                                // Removed 'brightness-0 invert' to show original colors
                                className="h-14 w-auto object-contain" 
                            />
                        </div>
                    </div>

                    {hotlines.length > 0 && (
                        <div className="flex min-w-0 flex-1 flex-col items-start gap-6">
                            <div className="space-y-2">
                                <span className="text-lg font-black uppercase tracking-widest text-red-300">Emergency</span>
                                <div className="h-1 w-12 rounded-full bg-red-400/50" />
                            </div>
                            <ul className="w-full divide-y divide-primary-foreground/10">
                                {hotlines.map((hotline) => (
                                    <li key={hotline.id} className="space-y-1 py-4 text-lg font-bold break-words first:pt-0 last:pb-0">
                                        <span className="block text-xs font-black uppercase tracking-widest text-primary-foreground/70">
                                            {hotline.name}
                                        </span>
                                        <PhoneLink number={hotline.number} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                {/* Footer Bottom */}
                <div className="mt-4 flex flex-col items-center justify-between gap-4 border-t border-primary-foreground/10 pt-8 text-[10px] sm:text-xs font-medium uppercase tracking-wide text-primary-foreground/50 sm:flex-row">
                    
                    <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-4 text-center sm:text-left">
                        <span>© {new Date().getFullYear()} All Rights Reserved</span>
                        <span className="hidden sm:inline">•</span>
                        <span>Developed by Gasan IT Task Force</span>
                    </div>

                    <div className="flex items-center gap-6">
                        <Link href="/privacy-policy" className="hover:text-white transition-colors">
                            Privacy Policy
                        </Link>
                        
                        {/* APP VERSION DISPLAY */}
                        <div className="rounded-full bg-primary-foreground/10 px-2 py-0.5 text-[9px] font-mono text-primary-foreground/70">
                            Version: {appVersion}
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
