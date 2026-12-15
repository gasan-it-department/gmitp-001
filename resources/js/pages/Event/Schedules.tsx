import { format, parseISO } from 'date-fns';
export type Session = { start_date: string; end_date: string; start_time: string | null; end_time: string | null; is_all_day: boolean };
export type Agenda = { schedules: Session[]; schedule_index: number; schedule_status: 'upcoming' | 'ongoing' | 'past' };
export function sessionLabel(row: Session, filipino = false) {
    const day = (value: string) => format(parseISO(value), 'MMM d, yyyy');
    const time = (value: string) => format(parseISO('2000-01-01T' + value), 'h:mm a');
    const same = row.start_date === row.end_date;
    if (row.is_all_day) return [day(row.start_date), same ? '' : ' – ' + day(row.end_date), filipino ? ' · Buong araw' : ' · All day'].join('');
    return (
        day(row.start_date) +
        ' · ' +
        time(row.start_time!) +
        (row.end_time
            ? ' – ' + (same ? '' : day(row.end_date) + ' · ') + time(row.end_time)
            : filipino
              ? ' · Walang itinakdang oras ng pagtatapos'
              : ' · No end time specified')
    );
}
export function ScheduleList({ item, compact, filipino, date }: { item: Agenda; compact?: boolean; filipino?: boolean; date?: string | null }) {
    return (
        <span className="block space-y-1">
            {item.schedules.map((row, index) => {
                const current = index === item.schedule_index;
                if ((compact && !current) || (date && (date < row.start_date || date > row.end_date))) return null;
                return (
                    <span key={index} className="block">
                        {current && index > 0 && item.schedule_status === 'upcoming' && (
                            <strong>{filipino ? 'Magpapatuloy · ' : 'Resumes · '}</strong>
                        )}
                        {sessionLabel(row, filipino)}
                    </span>
                );
            })}
            {compact && item.schedules.length > 1 && (
                <span className="block text-xs text-muted-foreground">
                    {item.schedules.length} {filipino ? 'iskedyul' : 'sessions'}
                </span>
            )}
        </span>
    );
}
