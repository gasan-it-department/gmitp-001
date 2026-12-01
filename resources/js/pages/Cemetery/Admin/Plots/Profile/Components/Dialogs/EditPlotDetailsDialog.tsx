import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    CemeterySiteListItem,
    PlotProfile as PlotProfileType,
    PlotTypeValue,
    SelectOption,
    UpdatePlotDetailsForm,
} from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { useForm } from '@inertiajs/react';
import { Edit3, Loader2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { profileDialog } from '../Helpers';

export function EditPlotDetailsDialog({
    municipality,
    site,
    plot,
    typeOptions,
}: {
    municipality: MunicipalityType;
    site: CemeterySiteListItem;
    plot: PlotProfileType;
    typeOptions: SelectOption<PlotTypeValue>[];
}) {
    const [open, setOpen] = useState(false);
    const form = useForm<UpdatePlotDetailsForm>({
        name: plot.name ?? '',
        type: plot.type ?? '',
        area_sqm: plot.area_sqm === null || plot.area_sqm === '' ? '' : Number(plot.area_sqm),
    });

    const close = () => {
        if (form.processing) return;
        setOpen(false);
        form.clearErrors();
        form.setData({
            name: plot.name ?? '',
            type: plot.type ?? '',
            area_sqm: plot.area_sqm === null || plot.area_sqm === '' ? '' : Number(plot.area_sqm),
        });
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.patch(`/api/cemetery-sites/${site.id}/plots/${plot.id}/details`, {
            headers: { 'X-Municipality-Slug': municipality.slug },
            preserveScroll: true,
            onSuccess: () => setOpen(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? setOpen(true) : close())}>
            <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(true)}
                className="min-h-11 border-[#dce2da] text-[#1c5b50] hover:bg-[#edf4ef]"
            >
                <Edit3 size={14} className="mr-2" />
                Edit Details
            </Button>
            <DialogContent className={profileDialog}>
                <form onSubmit={submit}>
                    <DialogHeader>
                        <DialogTitle>Edit Plot Details</DialogTitle>
                        <DialogDescription>Only standard plot labels and standard plot types are editable in this version.</DialogDescription>
                    </DialogHeader>
                    <div className="mt-5 grid gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="plot-name">Plot name</Label>
                            <Input
                                id="plot-name"
                                value={form.data.name}
                                onChange={(event) => form.setData('name', event.target.value)}
                                placeholder="e.g. LOT 737"
                            />
                            {form.errors.name && <p className="text-sm text-red-600">{form.errors.name}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label>Plot type</Label>
                            <Select value={form.data.type} onValueChange={(value) => form.setData('type', value as PlotTypeValue)}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {typeOptions.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {form.errors.type && <p className="text-sm text-red-600">{form.errors.type}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="plot-area">Area (sqm)</Label>
                            <Input
                                id="plot-area"
                                type="number"
                                step="0.01"
                                placeholder="e.g. 6.00"
                                value={form.data.area_sqm}
                                onChange={(event) => form.setData('area_sqm', event.target.value === '' ? '' : Number(event.target.value))}
                            />
                            <p className="text-xs text-slate-500">Optional lot size for standard physical plots.</p>
                            {form.errors.area_sqm && <p className="text-sm text-red-600">{form.errors.area_sqm}</p>}
                        </div>
                    </div>
                    <DialogFooter className="mt-6">
                        <Button type="button" variant="outline" onClick={close} disabled={form.processing}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Save Details
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
