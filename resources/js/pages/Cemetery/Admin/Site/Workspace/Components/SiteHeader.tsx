import { BarangaySelect } from '@/components/Shared/BarangaySelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CemeterySiteListItem, UpdateCemeterySiteForm } from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import cemetery from '@/routes/cemetery';
import { Link, useForm } from '@inertiajs/react';
import { MapPinned, Pencil, Plus } from 'lucide-react';
import { FormEvent, ReactNode, useState } from 'react';
import { CemeteryWorkspaceHeading } from '../../../Components/CemeteryWorkspaceHeading';

interface Props {
    site: CemeterySiteListItem;
    municipality: MunicipalityType;
}

const STATUS_CLASSES: Record<CemeterySiteListItem['status'], string> = {
    active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    inactive: 'bg-amber-50 text-amber-700 ring-amber-200',
    closed: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export function SiteHeader({ site, municipality }: Props) {
    const active = site.status === 'active';

    return (
        <>
            <section className="space-y-3 rounded-xl border border-[#dce2da] bg-[#edf4ef] p-4 sm:p-6">
                <CemeteryWorkspaceHeading area="Site workspace" title={site.name} description={formatAddress(site)}>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_CLASSES[site.status]}`}>
                        {site.status_label}
                    </span>
                </CemeteryWorkspaceHeading>
                {site.notes && <p className="max-w-3xl text-sm leading-6 wrap-anywhere text-[#52665c]">{site.notes}</p>}
                <div className="grid gap-2 @md:flex @md:flex-wrap">
                    <Button asChild size="lg" className="bg-[#1c5b50] text-white hover:bg-[#16473e]">
                        <Link href={`/${municipality.slug}/cemetery/admin/sites/${site.id}/map`}>
                            <MapPinned aria-hidden="true" /> Open Map
                        </Link>
                    </Button>
                    <EditSiteDialog site={site} municipality={municipality} />
                    {active && (
                        <Button asChild size="lg" variant="outline" className="bg-white text-[#1c5b50]">
                            <Link
                                href={cemetery.admin.sites.plots.create.page.url({
                                    municipality: municipality.slug,
                                    cemetery_site_id: site.id,
                                })}
                            >
                                <Plus className="mr-2 h-4 w-4" />
                                Register Plot
                            </Link>
                        </Button>
                    )}
                </div>
            </section>

            {!active && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    This Site is <span className="font-semibold">{site.status}</span>. Historical inventory remains visible, but new Plots cannot be
                    registered.
                </div>
            )}
        </>
    );
}

function EditSiteDialog({ site, municipality }: { site: CemeterySiteListItem; municipality: MunicipalityType }) {
    const [open, setOpen] = useState(false);
    const form = useForm<UpdateCemeterySiteForm>({
        name: site.name,
        psgc_barangay_code: site.psgc_barangay_code ?? '',
        street_name: site.street_name ?? '',
        notes: site.notes ?? '',
    });

    const openDialog = () => {
        form.setData({
            name: site.name,
            psgc_barangay_code: site.psgc_barangay_code ?? '',
            street_name: site.street_name ?? '',
            notes: site.notes ?? '',
        });
        form.clearErrors();
        setOpen(true);
    };

    const close = () => {
        if (form.processing) return;

        form.reset();
        form.clearErrors();
        setOpen(false);
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.patch(`/api/cemetery-sites/${site.id}`, {
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: true,
            onSuccess: close,
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? setOpen(true) : close())}>
            <DialogTrigger asChild>
                <Button type="button" size="lg" variant="outline" onClick={openDialog}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit Site
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Edit Cemetery Site</DialogTitle>
                    <DialogDescription>Update the site name, address, and notes. Site status changes are handled separately.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <Field label="Cemetery Site Name" error={form.errors.name}>
                        <Input
                            value={form.data.name}
                            onChange={(event) => form.setData('name', event.target.value)}
                            placeholder="GASAN CENTRAL CEMETERY"
                        />
                    </Field>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <BarangaySelect
                                municipalityId={municipality.psgc_municipal_id ?? ''}
                                value={form.data.psgc_barangay_code}
                                onChange={(selection) => form.setData('psgc_barangay_code', selection.psgc_code)}
                                disabled={!municipality.psgc_municipal_id}
                            />
                            {form.errors.psgc_barangay_code && (
                                <p className="mt-1 text-xs font-medium text-red-600">{form.errors.psgc_barangay_code}</p>
                            )}
                            {!municipality.psgc_municipal_id && (
                                <p className="mt-1 text-xs text-amber-700">Configure the municipality PSGC reference before selecting a barangay.</p>
                            )}
                        </div>
                        <Field label="Street / Purok" error={form.errors.street_name}>
                            <Input
                                value={form.data.street_name}
                                onChange={(event) => form.setData('street_name', event.target.value)}
                                placeholder="PUROK 2"
                            />
                        </Field>
                    </div>

                    <Field label="Administrative Notes" error={form.errors.notes}>
                        <Textarea
                            value={form.data.notes}
                            onChange={(event) => form.setData('notes', event.target.value)}
                            placeholder="Optional operational notes about this cemetery site."
                            className="min-h-28"
                        />
                    </Field>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close} disabled={form.processing}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing} className="bg-emerald-700 hover:bg-emerald-800">
                            {form.processing ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <div className="mt-1.5">{children}</div>
            {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
        </label>
    );
}

function formatAddress(site: CemeterySiteListItem): string {
    const parts = [site.street_name, site.barangay_name].filter(Boolean);

    return parts.length > 0 ? parts.join(', ') : 'No address recorded';
}
