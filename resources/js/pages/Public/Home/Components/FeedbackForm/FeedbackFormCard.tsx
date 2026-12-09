import { Card, CardContent } from '@/components/ui/card';
import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import ClassicDialog from '@/pages/Utility/ClassicDialog';
import feedback from '@/routes/feedback';
import { Link } from '@inertiajs/react';
import { ArrowRight, MessageSquare, Star } from 'lucide-react';
import { useState } from 'react';
import ServiceCardIllustration from '../ServiceCardIllustration';
import { FeedbackFormDialog } from './FeedbackFormDialog';

export default function FeedbackUi() {
    const { currentMunicipality } = useMunicipality();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [classicDialogOpen, setClassicDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        positiveButtonText: '',
        negativeButtonText: '',
        hideNegativeButton: false,
        action: '',
    });

    const ratingsUrl = `/${currentMunicipality.slug}/feedback/client/department-ratings`;

    return (
        <Card className="relative isolate overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-none transition-colors hover:border-slate-300">
            <ServiceCardIllustration name="feedback" />
            <CardContent className="grid gap-3 p-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-800">
                        <MessageSquare className="size-5" />
                    </div>

                    <div>
                        <h3 className="font-heading text-base font-bold text-slate-950 sm:text-lg">Magpadala ng Feedback</h3>
                        <p className="mt-1 text-sm leading-snug text-slate-600">Ibahagi ang iyong karanasan sa serbisyo ng munisipyo.</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-[3.25rem] sm:flex-col sm:items-end sm:pl-0">
                    <Link
                        href={feedback.create.url(currentMunicipality.slug)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                        Magpadala
                        <ArrowRight size={16} />
                    </Link>
                    <Link
                        href={ratingsUrl}
                        className="inline-flex min-h-9 items-center gap-1.5 px-1 text-sm font-medium text-slate-700 hover:underline"
                    >
                        <Star size={16} />
                        Tingnan ang ratings
                    </Link>
                </div>

                <FeedbackFormDialog
                    open={isDialogOpen}
                    onOpenChange={setIsDialogOpen}
                    onStatusChange={(status, message) => {
                        if (status === 'success') {
                            setClassicDialog((prev) => ({
                                ...prev,
                                isOpen: true,
                                title: 'Feedback Submitted',
                                message: message || 'Thank you for your feedback! We appreciate you taking the time to help us improve.',
                                positiveButtonText: 'Close',
                                negativeButtonText: '',
                                hideNegativeButton: true,
                            }));
                        } else {
                            setClassicDialog((prev) => ({
                                ...prev,
                                isOpen: true,
                                title: 'Something went wrong!',
                                message: message || 'Thank you for your feedback! We appreciate you taking the time to help us improve.',
                                positiveButtonText: 'Close',
                                negativeButtonText: '',
                                hideNegativeButton: true,
                            }));
                        }
                    }}
                />

                <ClassicDialog
                    title={classicDialogOpen.title}
                    message={classicDialogOpen.message}
                    open={classicDialogOpen.isOpen}
                    positiveButtonText={classicDialogOpen.positiveButtonText}
                    negativeButtonText={classicDialogOpen.negativeButtonText}
                    hideNegativeButton={classicDialogOpen.hideNegativeButton}
                    onPositiveClick={() => {
                        setClassicDialog((prev) => ({
                            ...prev,
                            isOpen: false,
                            action: '',
                        }));
                    }}
                    onNegativeClick={() => {
                        setClassicDialog((prev) => ({
                            ...prev,
                            isOpen: false,
                            action: '',
                        }));
                    }}
                />
            </CardContent>
        </Card>
    );
}
