import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import LogInSignUpDialog from '@/pages/Auth/LogInSignUpDialog';
import ClassicDialog from '@/pages/Utility/ClassicDialog';
import communityReport from '@/routes/communityReport';
import login from '@/routes/login';
import { SharedData } from '@/types';
import { router, usePage } from '@inertiajs/react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import ServiceCardIllustration from '../ServiceCardIllustration';

export default function ReportIssueCard() {
    const { auth, currentMunicipality } = usePage<SharedData>().props;
    const [isLogInSignUpDialogVisible, setLogInSignUpDialogVisible] = useState(false);
    const [classicDialog, setClassicDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        positiveButtonText: '',
        negativeButtonText: '',
        isNegativeButtonHidden: false,
    });

    useEffect(() => {
        if (auth.user !== null) {
            setLogInSignUpDialogVisible(false);
        }
    }, [auth.user]);

    return (
        <Card className="relative isolate overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-none transition-colors hover:border-slate-300">
            <ServiceCardIllustration name="community-report" />
            <CardContent className="grid gap-3 p-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-800">
                        <AlertTriangle className="size-5" />
                    </div>

                    <div>
                        <h3 className="font-heading text-base font-bold text-slate-950 sm:text-lg">I-report ang Isyu sa Komunidad</h3>
                        <p className="mt-1 text-sm leading-snug text-slate-600">
                            Ipaalam ang mga problema sa kalsada, ilaw sa poste, basura, at iba pa.
                        </p>
                    </div>
                </div>

                <div className="flex pl-[3.25rem] sm:pl-0">
                    <Button
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-blue-500"
                        onClick={() => {
                            if (auth.user === null) {
                                router.visit(login.page.url({ municipality: currentMunicipality.slug }));
                                return;
                            }
                            router.visit(communityReport.create.url({ municipality: currentMunicipality.slug }));
                        }}
                    >
                        Magpadala ng Report
                        <ArrowRight size={16} />
                    </Button>
                </div>
            </CardContent>

            <ClassicDialog
                title={classicDialog.title}
                message={classicDialog.message}
                open={classicDialog.isOpen}
                positiveButtonText={classicDialog.positiveButtonText}
                negativeButtonText={classicDialog.negativeButtonText}
                hideNegativeButton={classicDialog.isNegativeButtonHidden}
                onPositiveClick={() => {
                    setClassicDialog((prev) => ({
                        ...prev,
                        isOpen: false,
                    }));
                }}
                onNegativeClick={() => {
                    setClassicDialog((prev) => ({
                        ...prev,
                        isOpen: false,
                    }));
                }}
            />

            <LogInSignUpDialog isOpen={isLogInSignUpDialogVisible} onClose={() => setLogInSignUpDialogVisible(false)} />
        </Card>
    );
}
