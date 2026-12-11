import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';

function useNotificationPage() {
    return usePage<{ currentMunicipality: Municipality; notification_options: { available: boolean; schema: string } }>().props;
}

function defaultSummary(content: string) {
    return content
        .trim()
        .split(/(?<=[.!?])\s/)[0]
        .replace(/\s+/g, ' ')
        .slice(0, 240);
}

function NotificationSummary({ title, summary, onSummary }: { title: string; summary: string; onSummary: (value: string) => void }) {
    const { currentMunicipality } = useNotificationPage();

    return (
        <div className="space-y-2 text-sm">
            <p className="font-medium">
                {currentMunicipality.name} - {title}
            </p>
            <label className="block">
                Notification summary
                <textarea
                    required
                    maxLength={240}
                    className="block w-full rounded border p-2"
                    value={summary}
                    onChange={(event) => onSummary(event.target.value)}
                />
            </label>
        </div>
    );
}
export function NotificationFields({
    title,
    content,
    checked,
    summary,
    onCheck,
    onSummary,
}: {
    title: string;
    content: string;
    checked: boolean;
    summary: string;
    onCheck: (v: boolean) => void;
    onSummary: (v: string) => void;
}) {
    const { notification_options: options } = useNotificationPage();
    if (!options.available) return <p className="text-sm text-muted-foreground">Mobile notifications unavailable.</p>;
    return (
        <div className="space-y-2 text-left text-sm">
            <label className="flex items-center gap-2">
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                        onCheck(e.target.checked);
                        if (e.target.checked && !summary) onSummary(defaultSummary(content));
                    }}
                />{' '}
                {options.schema === 'test' ? 'Notify all AGA test devices' : 'Notify all AGA Mobile users across municipalities'}
            </label>
            {checked && <NotificationSummary title={title} summary={summary} onSummary={onSummary} />}
        </div>
    );
}

export function SendNotificationButton({
    item,
    resource = 'announcement',
}: {
    resource?: 'announcement' | 'event';
    item: { id: string; title: string; content: string };
}) {
    const { currentMunicipality, notification_options: options } = useNotificationPage();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [summary, setSummary] = useState('');
    const [error, setError] = useState('');
    const [confirmation, setConfirmation] = useState<{ schema: string; requestId: string } | null>(null);
    const testMode = (confirmation?.schema ?? options.schema) === 'test';
    const label = testMode ? 'Send test notification' : 'Send notification';

    const send = () => {
        if (!confirmation || busy) return;
        setBusy(true);
        setError('');
        router.post(
            `/api/${resource}/` + item.id + '/notifications',
            { notification_summary: summary.trim(), schema: confirmation.schema, request_id: confirmation.requestId },
            {
                headers: { 'X-Municipality-Slug': currentMunicipality.slug },
                preserveScroll: true,
                onError: (errors) => setError(errors.notification_summary ?? Object.values(errors)[0] ?? 'The notification could not be queued.'),
                onSuccess: () => setOpen(false),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(value) => {
                if (busy) return;
                if (value) {
                    setSummary(defaultSummary(item.content));
                    setError('');
                    setConfirmation({ schema: options.schema, requestId: globalThis.crypto.randomUUID() });
                }
                setOpen(value);
            }}
        >
            <DialogTrigger asChild>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={!options.available}
                    title={options.available ? undefined : 'Mobile notifications unavailable'}
                >
                    {label}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{label}</DialogTitle>
                    <DialogDescription>
                        {testMode
                            ? 'This sends to all eligible AGA test devices.'
                            : 'This sends to all eligible AGA Mobile users across municipalities.'}
                    </DialogDescription>
                </DialogHeader>
                <NotificationSummary title={item.title} summary={summary} onSummary={setSummary} />
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                <Button type="button" disabled={busy || !summary.trim()} onClick={send}>
                    {busy ? 'Queueing…' : label}
                </Button>
            </DialogContent>
        </Dialog>
    );
}
export function PublishButton({
    item,
    resource = 'announcement',
}: {
    resource?: 'announcement' | 'event';
    item: { id: string; title: string; content: string; is_published: boolean };
}) {
    const { currentMunicipality } = useNotificationPage();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notify, setNotify] = useState(false);
    const [summary, setSummary] = useState('');
    const save = (published: boolean) => {
        setBusy(true);
        router.patch(
            `/api/${resource}/` + item.id + '/publish',
            { is_published: published, notify_mobile: published && notify, notification_summary: summary },
            {
                headers: { 'X-Municipality-Slug': currentMunicipality.slug },
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onFinish: () => setBusy(false),
            },
        );
    };
    if (item.is_published)
        return (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => save(false)}>
                Unpublish
            </Button>
        );
    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                setOpen(v);
                if (v) {
                    setNotify(false);
                    setSummary('');
                }
            }}
        >
            <DialogTrigger asChild>
                <Button size="sm">Publish</Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Publish {item.title}?</DialogTitle>
                </DialogHeader>
                <NotificationFields
                    title={item.title}
                    content={item.content}
                    checked={notify}
                    summary={summary}
                    onCheck={setNotify}
                    onSummary={setSummary}
                />
                <Button disabled={busy || (notify && !summary.trim())} onClick={() => save(true)}>
                    {notify ? 'Publish and notify' : 'Publish'}
                </Button>
            </DialogContent>
        </Dialog>
    );
}
