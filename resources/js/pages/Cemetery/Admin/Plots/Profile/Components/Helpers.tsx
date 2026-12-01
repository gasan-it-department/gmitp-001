import { Label } from '@/components/ui/label';
import { ReactNode } from 'react';

export const toneClasses: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    rose: 'bg-rose-50 text-rose-700 ring-rose-200',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export const profileCard = 'min-w-0 rounded-xl border border-[#dce2da] bg-white p-4 sm:p-5';
export const profileCardTitle = 'font-serif text-xl font-medium text-[#183e37]';
export const profileDialog =
    'max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto overscroll-contain border-[#dce2da] bg-white p-4 sm:p-6 [&_[data-slot=dialog-header]]:pr-5 [&_[data-slot=dialog-header]]:text-left [&_[data-slot=dialog-title]]:font-serif [&_[data-slot=dialog-title]]:text-xl [&_[data-slot=dialog-title]]:text-[#183e37] [&_[data-slot=dialog-footer]_button]:min-h-11';

export function Stat({ label, value }: { label: string; value: string | null }) {
    return (
        <div className="min-w-0 bg-white p-3 sm:p-4">
            <div className="text-xs font-semibold tracking-wide text-[#52665c] uppercase">{label}</div>
            <div className="mt-1 text-lg font-semibold wrap-anywhere text-[#183e37]">{value ?? '-'}</div>
        </div>
    );
}

export function Detail({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="min-w-0 rounded-lg bg-[#f5f6f1] p-3">
            <div className="text-xs font-semibold tracking-wide text-[#52665c] uppercase">{label}</div>
            <div className="mt-1 text-sm font-medium wrap-anywhere text-[#183e37]">{value || '-'}</div>
        </div>
    );
}

export function Pill({ children }: { children: ReactNode }) {
    return (
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#1c5b50] ring-1 ring-[#dce2da] ring-inset">{children}</span>
    );
}

export function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
    return (
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-[#dce2da] bg-[#f5f6f1] p-4 text-sm text-[#52665c] [&_svg]:shrink-0">
            {icon}
            {text}
        </div>
    );
}

export function FormField({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
    return (
        <div className="space-y-2">
            <Label>{label}</Label>
            {children}
            {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
    );
}

export function formatDate(value: string | null) {
    if (!value) return '-';

    return new Intl.DateTimeFormat('en-PH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    }).format(new Date(value));
}

export function formatCurrency(value: string | number | null | undefined): string | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(Number(value));
}

export function toNumberOrBlank(value: string | number | null | undefined): number | '' {
    if (value === null || value === undefined || value === '') {
        return '';
    }

    return Number(value);
}

export function formatDateTime(value: string | null) {
    if (!value) return '-';

    return new Intl.DateTimeFormat('en-PH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(new Date(value));
}
