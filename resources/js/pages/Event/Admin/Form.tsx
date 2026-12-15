import { FormInput } from '@/components/FormInputField';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Municipality } from '@/Core/Types/Municipality/MunicipalityTypes';
import { NotificationFields } from '@/pages/Announcement/Admin/Notification';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Calendar, Eye, FileText, Globe, ImagePlus, MapPin, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { EventCard } from '../Client/EventCard';
import type { Session } from '../Schedules';
import ScheduleEditor, { blankSession, ready, scheduleErrors } from './ScheduleEditor';

type EnumOption = { value: string; label: string };

interface ExistingBanner {
    id: number | string;
    url: string;
    name: string;
}

interface EventDetail {
    id: string;
    title: string;
    description: string;
    type: EnumOption;
    is_published: boolean;
    schedules: Session[];
    location_name: string | null;
    banner: ExistingBanner | null;
}

interface Props {
    event: EventDetail | null;
    types: EnumOption[];
}

type FormShape = {
    title: string;
    description: string;
    type: string;
    schedules: Session[];
    location_name: string;
    is_published: boolean;
    notify_mobile: boolean;
    notification_summary: string;
    event_banner: File | null;
    _method?: 'PUT';
};

export default function EventForm({ event, types }: Props) {
    const { currentMunicipality } = usePage<{ currentMunicipality: Municipality }>().props;
    const slug = currentMunicipality.slug;
    const isEdit = event !== null;

    const initialForm: FormShape = {
        title: event?.title ?? '',
        description: event?.description ?? '',
        type: event?.type?.value ?? 'community',
        schedules: event?.schedules?.length ? event.schedules : [blankSession],
        location_name: event?.location_name ?? '',
        is_published: event?.is_published ?? false,
        notify_mobile: false,
        notification_summary: '',
        event_banner: null,
        ...(isEdit ? { _method: 'PUT' as const } : {}),
    };

    const { data, setData, post, processing, errors, clearErrors, progress, isDirty, transform, setError } = useForm<FormShape>(initialForm);

    const [confirm, setConfirm] = useState(false);
    const { notification_options } = usePage<{ notification_options: { schema: string; available: boolean } }>().props;
    const [pending, setPending] = useState(false);
    const [bannerPreview, setBannerPreview] = useState<string | null>(null);

    useEffect(
        () => () => {
            if (bannerPreview) URL.revokeObjectURL(bannerPreview);
        },
        [bannerPreview],
    );
    useEffect(() => {
        if (!isDirty) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = true;
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty]);
    const handleBannerChange = (file?: File) => {
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
            setError('event_banner', 'Choose a JPEG, PNG or WebP image up to 10 MB.');
            return;
        }
        setData('event_banner', file);
        setBannerPreview(URL.createObjectURL(file));
        clearErrors('event_banner');
    };

    const removeBanner = () => {
        clearErrors('event_banner');
        setData('event_banner', null);
        setBannerPreview(null);
    };

    const sessions = data.schedules
        .filter(ready)
        .sort((a, b) => (a.start_date + (a.start_time ?? '')).localeCompare(b.start_date + (b.start_time ?? '')));
    const notify = data.notify_mobile && notification_options.available && !event?.is_published;
    const blocked = processing || pending || Object.keys(scheduleErrors(data.schedules)).length > 0;
    const submit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (blocked) return;
        const button = (e.nativeEvent as SubmitEvent).submitter;
        const publish = button ? button.getAttribute('value') === 'publish' : !!event?.is_published;
        if (publish && notify) {
            if (!data.notification_summary.trim()) return;
            setConfirm(true);
            return;
        }
        if (!publish && event?.is_published && !window.confirm('Move this event to drafts and hide it from the public?')) return;
        save(publish);
    };
    function save(publish: boolean) {
        if (blocked) return;
        transform((values) => ({
            ...values,
            is_published: publish,
            notify_mobile: publish && notify,
            notification_summary: publish && notify ? values.notification_summary : '',
        }));
        const url = isEdit ? `/api/event/${event!.id}` : '/api/event';

        post(url, {
            headers: { 'X-Municipality-Slug': slug },
            forceFormData: true,
            preserveScroll: true,
            onError: () => {
                setConfirm(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            },
        });
    }

    const existingBanner = isEdit ? event!.banner : null;
    const willReplaceExisting = isEdit && data.event_banner !== null;

    return (
        <>
            <Head title={isEdit ? `Edit ${event!.title}` : 'New Event'} />

            <div className="mx-auto max-w-7xl px-3 py-5 font-sans sm:px-6 lg:p-8 [&_[data-slot=card-title]]:font-heading [&_h1]:font-heading">
                <form onSubmit={submit} className="min-w-0 space-y-5">
                    <header className="space-y-2">
                        <Link
                            href={`/${slug}/admin/event`}
                            onClick={(e) => {
                                if (isDirty && !window.confirm('Discard your unsaved changes?')) e.preventDefault();
                            }}
                            className="inline-flex items-center gap-2 text-sm text-muted-foreground"
                        >
                            <ArrowLeft className="size-4" />
                            Back to events
                        </Link>
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{isEdit ? 'Edit event' : 'Create event'}</h1>
                            {isDirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
                        </div>
                        {Object.keys(errors).length > 0 && (
                            <p role="alert" className="text-sm text-destructive">
                                {Object.values(errors)[0]}
                            </p>
                        )}
                    </header>{' '}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                        {/* Main Content Column (Left side) */}
                        <div className="min-w-0 space-y-5 lg:col-span-2">
                            {/* General Information */}
                            <Card className="shadow-sm">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-xl">
                                        <FileText className="h-5 w-5 text-muted-foreground" />
                                        General Information
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="space-y-2">
                                        <Label htmlFor="type" className="font-medium">
                                            Event Type <span className="text-destructive">*</span>
                                        </Label>
                                        <Select
                                            value={data.type}
                                            onValueChange={(value) => {
                                                setData('type', value);
                                                clearErrors('type');
                                            }}
                                        >
                                            <SelectTrigger id="type" className="w-full bg-white">
                                                <SelectValue placeholder="Select type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {types.map((opt) => (
                                                    <SelectItem key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {errors.type && <p className="mt-1 text-sm text-destructive">{errors.type}</p>}
                                    </div>
                                    <FormInput
                                        label="Event Title"
                                        id="title"
                                        value={data.title}
                                        onChange={(e) => {
                                            setData('title', e.target.value);
                                            clearErrors('title');
                                        }}
                                        placeholder="e.g., Annual Town Fiesta 2026"
                                        required
                                        error={errors.title}
                                    />

                                    <div className="space-y-2">
                                        <Label htmlFor="description" className="font-medium">
                                            Description <span className="text-destructive">*</span>
                                        </Label>
                                        <Textarea
                                            id="description"
                                            value={data.description}
                                            onChange={(e) => {
                                                setData('description', e.target.value);
                                                clearErrors('description');
                                            }}
                                            required
                                            rows={5}
                                            className="resize-y"
                                            placeholder="Tell citizens what to expect at this event…"
                                        />
                                        {errors.description && <p className="mt-1 text-sm text-destructive">{errors.description}</p>}
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Schedule & Location */}
                            <Card className="shadow-sm">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-xl">
                                        <Calendar className="h-5 w-5 text-muted-foreground" />
                                        Schedule & Location
                                    </CardTitle>
                                    <CardDescription>Add an end time and physical venue only when they apply to the event.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <ScheduleEditor
                                        rows={data.schedules}
                                        errors={errors}
                                        onPending={setPending}
                                        onChange={(rows) => {
                                            setData('schedules', rows);
                                            clearErrors(
                                                'schedules',
                                                ...(Object.keys(errors).filter((key) => key.startsWith('schedules.')) as (keyof FormShape)[]),
                                            );
                                        }}
                                    />

                                    <div className="space-y-1.5">
                                        <div className="relative">
                                            <FormInput
                                                label="Location (Optional)"
                                                id="location_name"
                                                value={data.location_name}
                                                onChange={(e) => {
                                                    setData('location_name', e.target.value);
                                                    clearErrors('location_name');
                                                }}
                                                placeholder="e.g., Municipal Plaza, Town Hall"
                                                error={errors.location_name}
                                            />
                                            <MapPin className="pointer-events-none absolute top-[38px] right-3 h-4 w-4 text-muted-foreground opacity-50" />
                                        </div>
                                        <p className="text-xs leading-5 text-muted-foreground">
                                            Leave blank for online, municipality-wide, or venue-free events.
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Sidebar Column (Right side) */}
                        <div className="min-w-0 space-y-5">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Globe className="size-5" />
                                        Publishing
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <p className="text-sm text-muted-foreground">
                                        {event?.is_published
                                            ? 'This event is public. Saving as a draft will hide it.'
                                            : 'Save privately as a draft or publish immediately.'}
                                    </p>
                                    {!event?.is_published && (
                                        <NotificationFields
                                            title={data.title}
                                            content={data.description}
                                            checked={notify}
                                            summary={data.notification_summary}
                                            onCheck={(value) => setData('notify_mobile', value)}
                                            onSummary={(value) => setData('notification_summary', value)}
                                        />
                                    )}
                                </CardContent>
                            </Card>
                            {/* Media Upload */}
                            <Card className="shadow-sm">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-xl">
                                        <ImagePlus className="h-5 w-5 text-muted-foreground" />
                                        Event Banner
                                    </CardTitle>
                                    <CardDescription>Drop an image here or choose a file.</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            handleBannerChange(e.dataTransfer.files[0]);
                                        }}
                                        className="flex flex-col items-center justify-center gap-4 rounded-lg border-2 border-dashed p-6 text-center transition-colors hover:bg-slate-50/50"
                                    >
                                        {/* Existing Banner Preview */}
                                        {isEdit && existingBanner && !willReplaceExisting && (
                                            <div className="w-full space-y-2">
                                                <div className="relative aspect-video w-full overflow-hidden rounded-md border shadow-sm">
                                                    <img
                                                        src={existingBanner.url}
                                                        alt={existingBanner.name}
                                                        className="h-full w-full object-contain"
                                                    />
                                                </div>
                                                <p className="text-left text-xs font-medium text-muted-foreground">Current Banner Image</p>
                                            </div>
                                        )}

                                        {/* New Banner Preview */}
                                        {bannerPreview && (
                                            <div className="w-full space-y-2">
                                                <div className="relative aspect-video w-full overflow-hidden rounded-md border shadow-sm ring-2 ring-primary/20">
                                                    <img src={bannerPreview} alt="banner preview" className="h-full w-full object-contain" />
                                                    <button
                                                        type="button"
                                                        onClick={removeBanner}
                                                        className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-black/80"
                                                        aria-label="Remove banner"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>
                                                <p className="text-left text-xs font-medium text-primary">New Banner Ready</p>
                                            </div>
                                        )}

                                        {/* Empty State */}
                                        {!existingBanner && !bannerPreview && (
                                            <div className="flex flex-col items-center gap-2 py-4 text-muted-foreground">
                                                <div className="rounded-full bg-slate-100 p-3">
                                                    <ImagePlus className="h-6 w-6 text-slate-400" />
                                                </div>
                                                <p className="text-sm font-medium">No banner uploaded</p>
                                            </div>
                                        )}

                                        <Button
                                            type="button"
                                            disabled={processing}
                                            variant={bannerPreview || existingBanner ? 'outline' : 'secondary'}
                                            className="mt-2 w-full"
                                            onClick={() => document.getElementById('event-banner-upload')?.click()}
                                        >
                                            {data.event_banner || existingBanner ? 'Change Banner Image' : 'Upload Banner Image'}
                                        </Button>

                                        <input
                                            id="event-banner-upload"
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            className="hidden"
                                            onChange={(e) => {
                                                handleBannerChange(e.target.files?.[0]);
                                                e.target.value = '';
                                            }}
                                        />

                                        <div className="mt-1 space-y-1 text-xs text-muted-foreground">
                                            <p>Recommended ratio: 16:9 (Max 10MB)</p>
                                            <p>Supported: JPEG, PNG, WebP</p>
                                        </div>

                                        {errors.event_banner && <p className="mt-1 text-sm font-medium text-destructive">{errors.event_banner}</p>}

                                        {/* Upload Progress Bar */}
                                        {progress && (
                                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                                <div
                                                    className="h-full bg-primary transition-all duration-300 ease-in-out"
                                                    style={{ width: `${progress.percentage ?? 0}%` }}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                            <section className="space-y-3">
                                <h2 className="flex items-center gap-2 font-heading font-semibold">
                                    <Eye className="size-5" />
                                    Public preview
                                </h2>
                                <EventCard
                                    home
                                    item={{
                                        id: event?.id ?? '',
                                        title: data.title || 'Event title',
                                        description: data.description,
                                        type: types.find((t) => t.value === data.type) ?? { label: data.type, value: data.type },
                                        location_name: data.location_name,
                                        banner_url: bannerPreview ?? existingBanner?.url ?? null,
                                        schedules: sessions,
                                        schedule_index: 0,
                                        schedule_status: 'upcoming',
                                    }}
                                />
                            </section>
                        </div>
                    </div>
                    <footer className="sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur">
                        {pending && <span className="mr-auto text-xs">Generate daily sessions before saving.</span>}
                        <Button
                            type="submit"
                            value="draft"
                            formNoValidate
                            variant="outline"
                            disabled={blocked}
                            className="min-h-11 flex-1 px-2 sm:flex-none sm:px-4"
                        >
                            Save as draft
                        </Button>
                        <Button
                            type="submit"
                            value="publish"
                            disabled={blocked || (notify && !data.notification_summary.trim())}
                            className="min-h-11 flex-1 sm:flex-none"
                        >
                            {processing ? 'Saving…' : event?.is_published ? 'Save changes' : notify ? 'Publish & notify' : 'Publish event'}
                        </Button>
                    </footer>
                </form>
                <Dialog open={confirm} onOpenChange={setConfirm}>
                    <DialogContent className="[overflow-wrap:anywhere]">
                        <DialogTitle>Publish and notify?</DialogTitle>
                        <DialogDescription>
                            This will publish the event and notify{' '}
                            {notification_options.schema === 'test' ? 'all AGA test devices' : 'all AGA Mobile users across municipalities'}.
                        </DialogDescription>
                        <div className="rounded-lg bg-muted p-4">
                            <strong>
                                {currentMunicipality.name} – {data.title}
                            </strong>
                            <p>{data.notification_summary}</p>
                        </div>
                        <Button disabled={processing} onClick={() => save(true)}>
                            Publish & notify
                        </Button>
                        <Button variant="outline" onClick={() => setConfirm(false)}>
                            Cancel
                        </Button>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}
