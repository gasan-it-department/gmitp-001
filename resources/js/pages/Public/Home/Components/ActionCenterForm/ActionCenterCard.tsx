import { Card, CardContent } from '@/components/ui/card';
import { portal } from '@/routes/actionCenter';
import login from '@/routes/login';
import { SharedData } from '@/types';
import { Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, LayoutDashboard } from 'lucide-react';
import ServiceCardIllustration from '../ServiceCardIllustration';

export default function ActionCenterUi() {
    const { auth, currentMunicipality } = usePage<SharedData>().props;

    return (
        <Card className="relative isolate overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-none transition-colors hover:border-slate-300">
            <ServiceCardIllustration name="action-center" />
            <CardContent className="grid gap-3 p-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-800">
                        <LayoutDashboard className="size-5" />
                    </div>

                    <div>
                        <h3 className="font-heading text-base font-bold text-slate-950 sm:text-lg">Action Center</h3>
                        <p className="mt-1 text-sm leading-snug text-slate-600">Alamin ang mga programa at mag-apply para sa tulong ng munisipyo.</p>
                    </div>
                </div>

                <div className="flex pl-[3.25rem] sm:pl-0">
                    <Link
                        disabled
                        href={portal.url({ municipality: currentMunicipality.slug })}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-blue-500"
                        onClick={(e) => {
                            if (auth.user === null) {
                                e.preventDefault();
                                router.visit(login.page.url({ municipality: currentMunicipality.slug }));
                            }
                        }}
                    >
                        Buksan ang Action Center
                        <ArrowRight size={16} />
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
}
