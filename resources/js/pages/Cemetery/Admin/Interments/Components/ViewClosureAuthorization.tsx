import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import cemetery from '@/routes/cemetery';
import axios from 'axios';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';

type Authorization = {
    request_type: string;
    requester_name: string;
    requester_relationship: string;
    leaseholder_name: string | null;
    requester_is_leaseholder: boolean;
    consent_confirmed: boolean | null;
    consent_method: string | null;
    consent_reference: string | null;
    notes: string | null;
    evidence: { name: string; url: string } | null;
};

export function ViewClosureAuthorization({ municipality, intermentId }: { municipality: string; intermentId: string }) {
    const [open, setOpen] = useState(false);
    const [authorization, setAuthorization] = useState<Authorization | null>();
    const [error, setError] = useState('');
    const url = cemetery.admin.interments.authorization.show.url({ municipality, interment_id: intermentId });

    useEffect(() => {
        if (!open) return;
        const request = new AbortController();
        axios
            .get<{ data: Authorization | null }>(url, { headers: { Accept: 'application/json' }, signal: request.signal })
            .then(({ data }) => {
                if (!request.signal.aborted) setAuthorization(data.data);
            })
            .catch((error: unknown) => {
                if (request.signal.aborted) return;
                setError(
                    axios.isAxiosError(error) && error.response?.status === 403
                        ? 'You do not have permission to view this authorization.'
                        : 'Unable to load authorization details. Close this dialog and try again.',
                );
            });
        return () => request.abort();
    }, [open, url]);

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                setAuthorization(undefined);
                setError('');
                setOpen(nextOpen);
            }}
        >
            <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="min-h-10 border-[#dce2da] text-[#1c5b50] hover:bg-[#edf4ef]">
                    <FileText aria-hidden="true" /> View Authorization
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain border-[#dce2da] bg-white p-4 sm:p-6">
                <DialogHeader className="pr-6 text-left">
                    <DialogTitle className="font-serif text-xl text-[#183e37]">Closure Authorization</DialogTitle>
                    <DialogDescription>Requester and consent recorded for this interment closure.</DialogDescription>
                </DialogHeader>
                {error ? (
                    <p role="alert" className="text-sm text-red-700">
                        {error}
                    </p>
                ) : authorization === undefined ? (
                    <p role="status" className="text-sm text-[#52665c]">
                        Loading authorization...
                    </p>
                ) : authorization === null ? (
                    <p className="rounded-lg bg-[#f5f6f1] p-3 text-sm text-[#52665c]">No authorization was recorded for this closure.</p>
                ) : (
                    <>
                        <dl className="grid gap-3 rounded-lg border border-[#dce2da] bg-[#edf4ef] p-3 text-sm sm:grid-cols-2">
                            <Field label="Action" value={authorization.request_type} />
                            <Field label="Requested by" value={authorization.requester_name} />
                            <Field label="Relationship / role" value={authorization.requester_relationship} />
                            <Field label="Leaseholder at the time" value={authorization.leaseholder_name ?? 'None recorded'} />
                            <Field label="Consent method" value={authorization.consent_method ?? 'Not recorded'} />
                            {authorization.consent_confirmed !== null && (
                                <Field label="Leaseholder consent" value={authorization.consent_confirmed ? 'Confirmed' : 'Not confirmed'} />
                            )}
                            {authorization.requester_is_leaseholder && <Field label="Requester was the leaseholder" value="Yes" />}
                            {authorization.consent_reference && <Field label="Consent reference" value={authorization.consent_reference} />}
                            {authorization.notes && (
                                <div className="sm:col-span-2">
                                    <Field label="Request notes" value={authorization.notes} />
                                </div>
                            )}
                        </dl>
                        <section className="space-y-2 text-sm" aria-label="Authorization evidence">
                            <h3 className="font-semibold text-[#183e37]">Authorization evidence</h3>
                            {authorization.evidence ? (
                                <>
                                    <p className="wrap-anywhere text-[#52665c]">{authorization.evidence.name}</p>
                                    <div className="flex flex-wrap gap-2">
                                        <Button asChild variant="outline" className="min-h-11 text-[#1c5b50]">
                                            <a href={authorization.evidence.url} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink aria-hidden="true" /> Open evidence
                                            </a>
                                        </Button>
                                        <Button asChild variant="outline" className="min-h-11 text-[#1c5b50]">
                                            <a href={authorization.evidence.url + '?download=1'}>
                                                <Download aria-hidden="true" /> Download evidence
                                            </a>
                                        </Button>
                                    </div>
                                </>
                            ) : (
                                <p className="text-[#52665c]">No evidence file was attached.</p>
                            )}
                        </section>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs font-semibold text-[#52665c]">{label}</dt>
            <dd className="font-medium wrap-anywhere whitespace-pre-wrap text-[#183e37]">{value}</dd>
        </div>
    );
}
