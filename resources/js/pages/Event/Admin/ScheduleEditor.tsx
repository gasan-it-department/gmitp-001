import { Button } from '@/components/ui/button';
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { CalendarDays, CalendarRange, Copy, Plus, Repeat, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { sessionLabel, type Session } from '../Schedules';
export const blankSession: Session = { start_date: '', end_date: '', start_time: null, end_time: null, is_all_day: false };
const modes = [
    ['single', 'Single', 'One continuous event, even overnight.', CalendarRange],
    ['daily', 'Daily', 'Same hours each day in a date range.', Repeat],
    ['custom', 'Custom', 'Individual dates or multiple sessions.', CalendarDays],
] as const;
export function ready(row: Session) {
    return !!(
        row.start_date &&
        row.end_date &&
        row.end_date >= row.start_date &&
        (row.is_all_day || (row.start_time && (row.end_date === row.start_date || row.end_time)))
    );
}
export function scheduleErrors(rows: Session[]) {
    const issues: Record<number, string> = {};
    const sorted = rows
        .map((row, i) => ({ row, i }))
        .filter(({ row }) => ready(row))
        .map(({ row, i }) => {
            const start = row.start_date + ' ' + (row.start_time || '00:00').padEnd(8, ':00');
            const end = row.is_all_day ? row.end_date + ' 23:59:59' : row.end_time ? row.end_date + ' ' + row.end_time.padEnd(8, ':00') : start;
            if (row.end_time && end <= start) issues[i] = 'End time must be after the start time.';
            return { start, end, i };
        })
        .sort((a, b) => a.start.localeCompare(b.start));
    sorted.forEach(({ start, i }, index) => {
        const prev = sorted[index - 1];
        if (prev && (start === prev.start || start < prev.end)) issues[i] = 'Overlaps session ' + (prev.i + 1) + '. Choose another date or time.';
    });
    return issues;
}
export default function ScheduleEditor({
    rows,
    onChange,
    errors,
    onPending,
}: {
    onPending: (pending: boolean) => void;
    rows: Session[];
    onChange: (rows: Session[]) => void;
    errors: Record<string, string | undefined>;
}) {
    const [mode, setMode] = useState(rows.length > 1 ? 'custom' : 'single');
    const [until, setUntil] = useState('');
    const [expandedDates, setExpandedDates] = useState<number[]>([]);
    const issues = scheduleErrors(rows);
    const ordered = rows.filter(ready).sort((a, b) => a.start_date.localeCompare(b.start_date));
    const daily = mode === 'daily';
    const count = differenceInCalendarDays(parseISO(until), parseISO(rows[0].start_date)) + 1;
    const valid = count >= 1 && count <= 100 && ready(rows[0]) && !issues[0];
    const field = 'mt-1 block w-full min-w-0 min-h-11 rounded-lg border bg-background p-2 text-base sm:text-sm focus:ring-2 focus:ring-primary/30';
    function generate() {
        if (!valid) return;
        onChange(
            Array.from({ length: count }, (_, i) => {
                const date = format(addDays(parseISO(rows[0].start_date), i), 'yyyy-MM-dd');
                return { ...rows[0], start_date: date, end_date: date };
            }),
        );
        setMode('custom');
        onPending(false);
    }
    return (
        <div className="space-y-4 text-sm">
            <fieldset>
                <legend className="mb-2 font-medium">Schedule type</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                    {modes.map(([value, title, hint, Icon]) => (
                        <label
                            key={value}
                            className="flex cursor-pointer gap-3 rounded-xl border p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 sm:flex-col"
                        >
                            <input
                                type="radio"
                                className="sr-only"
                                name="schedule_mode"
                                checked={mode === value}
                                onChange={() => {
                                    if (
                                        rows.length > 1 &&
                                        !window.confirm('Keep only the first session? The other sessions will be removed from this form.')
                                    )
                                        return;
                                    setMode(value);
                                    setExpandedDates([]);
                                    onPending(value === 'daily');
                                    if (value === 'daily') {
                                        setUntil(rows[0].end_date);
                                        onChange([{ ...rows[0], end_date: rows[0].start_date }]);
                                    } else onChange([rows[0]]);
                                }}
                            />
                            <Icon className="size-5 shrink-0 text-primary" />
                            <span>
                                <strong>{title}</strong>
                                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{hint}</span>
                            </span>
                        </label>
                    ))}
                </div>
            </fieldset>
            {rows.map((row, i) => {
                const multi = !daily && (expandedDates.includes(i) || row.start_date !== row.end_date);
                const error = issues[i] || Object.entries(errors).find(([key]) => key.startsWith('schedules.' + i + '.'))?.[1];
                const update = (change: Partial<Session>) => onChange(rows.map((r, j) => (i === j ? { ...r, ...change } : r)));
                return (
                    <details
                        key={i}
                        open={rows.length === 1 || !ready(row) || !!error || i === rows.length - 1}
                        className="min-w-0 space-y-3 rounded-xl border p-3 sm:p-4"
                        onInvalidCapture={(e) => {
                            e.currentTarget.open = true;
                        }}
                    >
                        <summary className="cursor-pointer leading-6 font-medium">
                            {rows.length > 1 ? 'Session ' + (i + 1) + ' · ' : ''}
                            {ready(row) ? sessionLabel(row) : 'Set dates and times'}
                        </summary>
                        <div className="flex flex-wrap items-center justify-between gap-x-3">
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={row.is_all_day}
                                    onChange={(e) => update({ is_all_day: e.target.checked, start_time: null, end_time: null })}
                                />
                                All day
                            </label>
                            {!daily && (
                                <label className="flex min-h-11 items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={multi}
                                        onChange={(e) => {
                                            setExpandedDates(e.target.checked ? [...expandedDates, i] : expandedDates.filter((n) => n !== i));
                                            update({ end_date: e.target.checked ? '' : row.start_date });
                                        }}
                                    />
                                    Ends on a different date
                                </label>
                            )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label>
                                {daily || multi ? 'Start date' : 'Event date'}
                                <input
                                    className={field}
                                    type="date"
                                    required
                                    value={row.start_date}
                                    onChange={(e) => {
                                        const date = e.target.value;
                                        update({
                                            start_date: date,
                                            end_date: multi ? row.end_date : date,
                                        });
                                    }}
                                />
                            </label>
                            {(daily || multi) && (
                                <label>
                                    End date
                                    <input
                                        className={field}
                                        type="date"
                                        min={row.start_date}
                                        required
                                        value={daily ? until : row.end_date}
                                        onChange={(e) => (daily ? setUntil(e.target.value) : update({ end_date: e.target.value }))}
                                    />
                                </label>
                            )}
                            {!row.is_all_day && (
                                <>
                                    <label>
                                        Start time
                                        <input
                                            type="time"
                                            step="any"
                                            className={field}
                                            required
                                            value={row.start_time ?? ''}
                                            onChange={(e) => update({ start_time: e.target.value || null })}
                                        />
                                    </label>
                                    <label>
                                        End time {row.start_date === row.end_date && '(optional)'}
                                        <input
                                            type="time"
                                            step="any"
                                            className={field}
                                            required={row.start_date !== row.end_date}
                                            value={row.end_time ?? ''}
                                            onChange={(e) => update({ end_time: e.target.value || null })}
                                        />
                                    </label>
                                </>
                            )}
                        </div>
                        {error && (
                            <p role="alert" className="text-destructive">
                                {error}
                            </p>
                        )}
                        {mode === 'custom' && (
                            <div className="flex flex-wrap justify-end gap-2">
                                <Button type="button" variant="outline" disabled={rows.length >= 100} onClick={() => onChange([...rows, { ...row }])}>
                                    <Copy />
                                    Duplicate
                                </Button>
                                {rows.length > 1 && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="text-destructive"
                                        onClick={() => {
                                            setExpandedDates(expandedDates.filter((n) => n !== i).map((n) => (n > i ? n - 1 : n)));
                                            onChange(rows.filter((_, j) => j !== i));
                                        }}
                                    >
                                        <Trash2 />
                                        Remove
                                    </Button>
                                )}
                            </div>
                        )}
                    </details>
                );
            })}
            {daily && (
                <div>
                    <Button type="button" disabled={!valid} onClick={generate}>
                        Generate {valid ? count : ''} sessions
                    </Button>
                    <p className="mt-2 text-muted-foreground">
                        Generate up to 100 daily sessions before saving. You can edit each session afterward.
                    </p>
                </div>
            )}
            {mode === 'custom' && (
                <Button type="button" variant="outline" disabled={rows.length >= 100} onClick={() => onChange([...rows, { ...blankSession }])}>
                    <Plus />
                    Add session
                </Button>
            )}
            {!daily && ordered.length > 0 && (
                <div className="rounded-xl bg-primary/5 p-4 text-sm" aria-live="polite">
                    <strong>Schedule summary</strong>
                    <p className="mt-1">
                        {ordered.length === 1
                            ? sessionLabel(ordered[0])
                            : ordered.length +
                              ' sessions · ' +
                              format(parseISO(ordered[0].start_date), 'MMM d, yyyy') +
                              ' – ' +
                              format(parseISO(ordered[ordered.length - 1].end_date), 'MMM d, yyyy')}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Philippine Standard Time (UTC+8)</p>
                </div>
            )}
            {Object.entries(errors)
                .filter(([key]) => key === 'schedules')
                .map(([key, value]) => (
                    <p key={key} role="alert" className="text-destructive">
                        {value}
                    </p>
                ))}
        </div>
    );
}
