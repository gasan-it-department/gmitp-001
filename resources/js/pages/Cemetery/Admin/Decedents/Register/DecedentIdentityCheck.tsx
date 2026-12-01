import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { RegisterDecedentForm } from '@/Core/Types/Cemetery/cemetery';
import { cn } from '@/lib/utils';
import cemetery from '@/routes/cemetery';
import { Head, Link } from '@inertiajs/react';
import axios from 'axios';
import { ArrowRight, ExternalLink, Search } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DecedentWorkspaceHeading } from '../Components/DecedentWorkspaceHeading';

export type DecedentIdentityKind = 'legal_name' | 'memorial_name' | 'unidentified';
type Identity = Pick<
    RegisterDecedentForm,
    'first_name' | 'middle_name' | 'last_name' | 'suffix' | 'memorial_name' | 'date_of_birth' | 'date_of_death'
>;
type Field = { key: keyof Identity; label: string; maxLength?: number; required?: boolean; type?: 'date' };
type Candidate = {
    id: string;
    full_name: string;
    registration_status: string;
    date_of_birth: string | null;
    date_of_death: string | null;
    same_birth_date: boolean;
    same_death_date: boolean;
    current_burial: { site: string | null; section: string | null; block: string | null; plot: string } | null;
};
type CheckResult = { candidates: Candidate[]; more: boolean };

const legalFields: Field[] = [
    { key: 'first_name', label: 'First Name', required: true, maxLength: 100 },
    { key: 'middle_name', label: 'Middle Name', maxLength: 100 },
    { key: 'last_name', label: 'Last Name', required: true, maxLength: 100 },
    { key: 'suffix', label: 'Suffix', maxLength: 20 },
];
const memorialFields: Field[] = [{ key: 'memorial_name', label: 'Memorial Display Name', required: true, maxLength: 255 }];
const dateFields: Field[] = [
    { key: 'date_of_birth', label: 'Date of Birth (if known)', type: 'date' },
    { key: 'date_of_death', label: 'Date of Death (if known)', type: 'date' },
];
const fieldStyle = 'block min-h-11 w-full min-w-0 rounded-lg border border-[#d6dfd9] bg-white px-3 text-base sm:text-sm';
const primaryStyle = 'bg-[#1c5b50] text-white hover:bg-[#16473e]';
const dateFormat = new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateLabel = (date: string | null) => (date ? dateFormat.format(new Date(date)) : 'Not recorded');

export function DecedentIdentityCheck({
    municipalitySlug,
    identity,
    kind,
    onFieldChange,
    onKindChange,
    onContinue,
}: {
    municipalitySlug: string;
    identity: Identity;
    kind: DecedentIdentityKind;
    onFieldChange: (field: keyof Identity, value: string) => void;
    onKindChange: (kind: DecedentIdentityKind) => void;
    onContinue: () => void;
}) {
    const [result, setResult] = useState<CheckResult | null>(null);
    const [matchesReviewed, setMatchesReviewed] = useState(false);
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState('');
    const activeCheck = useRef<AbortController | null>(null);
    const nameFields = kind === 'legal_name' ? legalFields : memorialFields;
    const canCheck = kind !== 'unidentified' && nameFields.every(({ key, required }) => !required || identity[key].trim());

    useEffect(() => () => activeCheck.current?.abort(), []);

    const clearResult = () => {
        setResult(null);
        setMatchesReviewed(false);
        setError('');
    };

    const check = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!canCheck || activeCheck.current) return;

        const request = new AbortController();
        activeCheck.current = request;
        setChecking(true);
        clearResult();
        try {
            const { data } = await axios.post<CheckResult>(
                '/api/decedents/registration-check',
                {
                    name_kind: kind,
                    ...(kind === 'legal_name'
                        ? { first_name: identity.first_name.trim(), last_name: identity.last_name.trim() }
                        : { memorial_name: identity.memorial_name.trim() }),
                    date_of_birth: identity.date_of_birth || null,
                    date_of_death: identity.date_of_death || null,
                },
                { headers: { 'X-Municipality-Slug': municipalitySlug }, signal: request.signal },
            );
            if (request.signal.aborted) return;
            if (data.candidates.length) setResult(data);
            else onContinue();
        } catch (failure) {
            if (!request.signal.aborted) {
                const message = axios.isAxiosError(failure) && failure.response?.status === 422 ? failure.response.data?.message : null;
                setError(message || 'Could not check the decedent registry. Try again.');
            }
        } finally {
            activeCheck.current = null;
            if (!request.signal.aborted) setChecking(false);
        }
    };

    return (
        <div className="decedent-workspace">
            <Head title="Register Decedent" />
            <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
                <DecedentWorkspaceHeading title="Register Decedent" description="Check the cemetery registry before creating a new record." />
                <form className="decedent-identity-check max-w-3xl space-y-4 rounded-xl border border-[#dce2da] bg-white p-4 sm:p-6" onSubmit={check}>
                    <div>
                        <h2 className="font-semibold">Step 1 of 2: Check for an existing record</h2>
                        <p className="mt-1 text-sm text-[#52665c]">Enter the name as it appears in your records. Leave unknown dates blank.</p>
                    </div>
                    <fieldset className="min-w-0 space-y-4" disabled={checking}>
                        <label className="block max-w-xs space-y-1.5 text-sm font-medium text-slate-700">
                            <span>Identity type</span>
                            <select
                                className={fieldStyle}
                                value={kind}
                                onChange={(event) => {
                                    clearResult();
                                    onKindChange(event.target.value as DecedentIdentityKind);
                                }}
                            >
                                <option value="legal_name">Legal name</option>
                                <option value="memorial_name">Memorial name (no legal name)</option>
                                <option value="unidentified">Unidentified person</option>
                            </select>
                        </label>
                        {kind !== 'unidentified' ? (
                            <div className="decedent-form-fields">
                                {[...nameFields, ...dateFields].map(({ key, label, required, type, maxLength }) => (
                                    <label key={key} className="block space-y-1.5 text-sm font-medium text-slate-700">
                                        <span>{label}</span>
                                        <Input
                                            type={type ?? 'text'}
                                            required={required}
                                            maxLength={maxLength}
                                            value={identity[key]}
                                            className={cn(fieldStyle, !type && 'uppercase')}
                                            onChange={(event) => {
                                                clearResult();
                                                onFieldChange(key, event.target.value);
                                            }}
                                        />
                                    </label>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-[#52665c]">An unidentified record can continue without a name check.</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {kind === 'unidentified' ? (
                                <Button type="button" size="lg" className={primaryStyle} onClick={onContinue}>
                                    Continue to registration <ArrowRight aria-hidden="true" />
                                </Button>
                            ) : (
                                <Button type="submit" size="lg" className={primaryStyle} disabled={!canCheck || checking}>
                                    <Search aria-hidden="true" /> {checking ? 'Checking registry...' : 'Check & continue'}
                                </Button>
                            )}
                            <Button asChild size="lg" variant="ghost">
                                <Link href={cemetery.admin.decedents.list.page.url({ municipality: municipalitySlug })}>Cancel</Link>
                            </Button>
                        </div>
                        {kind !== 'unidentified' && !canCheck && (
                            <p className="text-xs text-[#52665c]">
                                {kind === 'legal_name' ? 'Enter the first and last name' : 'Enter the memorial name'} to check the registry and
                                continue.
                            </p>
                        )}
                    </fieldset>
                    {error && (
                        <p role="alert" className="text-sm font-medium text-red-700">
                            {error}
                        </p>
                    )}
                    {result && (
                        <section aria-labelledby="decedent-matches-heading" className="space-y-3 border-t border-[#dce2da] pt-4">
                            <div>
                                <h2 id="decedent-matches-heading" role="status" className="font-semibold text-amber-900">
                                    Possible duplicate records
                                </h2>
                                <p className="text-sm text-[#52665c]">
                                    Compare the details with your paper record. A matching name alone does not mean it is the same person.
                                </p>
                            </div>
                            <ul className="space-y-2">
                                {result.candidates.map((candidate) => (
                                    <li key={candidate.id}>
                                        <MatchCard candidate={candidate} municipalitySlug={municipalitySlug} kind={kind} />
                                    </li>
                                ))}
                            </ul>
                            {result.more && (
                                <p className="text-sm text-[#52665c]">
                                    Showing the first 10 matches. Adding a known date can bring closer matches to the top.
                                </p>
                            )}
                            <section aria-labelledby="decedent-match-review-heading" className="mt-8 border-t border-[#dce2da] pt-5 sm:mt-10 sm:pt-6">
                                <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3 sm:p-4">
                                    <div>
                                        <h3 id="decedent-match-review-heading" className="font-semibold text-red-900">
                                            Before creating a new record
                                        </h3>
                                        <p className="mt-1 text-sm text-red-900">
                                            If this person is already listed above, open the existing record instead.
                                        </p>
                                    </div>
                                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-slate-800">
                                        <input
                                            type="checkbox"
                                            className="size-4 shrink-0 accent-red-700"
                                            checked={matchesReviewed}
                                            onChange={(event) => setMatchesReviewed(event.target.checked)}
                                        />
                                        I reviewed the possible matches.
                                    </label>
                                    <Button
                                        type="button"
                                        size="lg"
                                        className="h-auto min-h-11 w-full bg-red-700 px-4 py-2 whitespace-normal text-white hover:bg-red-800 focus-visible:ring-red-500 sm:w-auto"
                                        disabled={!matchesReviewed}
                                        onClick={onContinue}
                                    >
                                        Continue with new record <ArrowRight aria-hidden="true" />
                                    </Button>
                                </div>
                            </section>
                        </section>
                    )}
                </form>
            </div>
        </div>
    );
}

function MatchCard({ candidate, municipalitySlug, kind }: { candidate: Candidate; municipalitySlug: string; kind: DecedentIdentityKind }) {
    const sameName = kind === 'memorial_name' ? 'Same memorial name' : 'Same first and last name';
    const stronger = candidate.same_birth_date || candidate.same_death_date;
    const matchingDates = [candidate.same_birth_date && 'birth date', candidate.same_death_date && 'death date'].filter(Boolean).join(' and ');
    const burial = candidate.current_burial;

    return (
        <article className="space-y-2 rounded-lg border border-[#dce2da] bg-[#fafbf7] p-3 text-sm wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{candidate.full_name}</h3>
                <span className="rounded-full bg-[#e8f1ec] px-2 py-0.5 text-xs font-medium">{candidate.registration_status}</span>
            </div>
            <p className={cn('text-xs', stronger ? 'font-semibold text-amber-900' : 'text-[#52665c]')}>
                {sameName}
                {stronger ? `; matching ${matchingDates}` : ''}
            </p>
            <p>
                Born: {dateLabel(candidate.date_of_birth)} &middot; Died: {dateLabel(candidate.date_of_death)}
            </p>
            <p>
                {burial ? (
                    <>
                        <strong>Current burial:</strong> {[burial.site, burial.section, burial.block, burial.plot].filter(Boolean).join(' / ')}
                    </>
                ) : (
                    'No current plot assigned'
                )}
            </p>
            <Button asChild variant="outline" size="lg" className="max-w-full">
                <a href={cemetery.admin.decedents.profile.page.url([municipalitySlug, candidate.id])} target="_blank" rel="noreferrer">
                    Open existing record <ExternalLink aria-hidden="true" />
                    <span className="sr-only"> for {candidate.full_name} (opens in a new tab)</span>
                </a>
            </Button>
        </article>
    );
}
