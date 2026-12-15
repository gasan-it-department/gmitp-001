<?php

namespace App\Core\Event\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Validation\ValidationException;

class EventSchedule extends Model
{
    use HasUlids;

    protected $fillable = ['starts_at', 'ends_at', 'is_all_day'];

    protected $casts = ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'is_all_day' => 'boolean'];

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public static function rules(): array
    {
        return [
            'schedules' => ['sometimes', 'array', 'list', 'min:1', 'max:100'],
            'schedules.*' => ['array'],
            'schedules.*.start_date' => ['required', 'date_format:Y-m-d'],
            'schedules.*.end_date' => ['required', 'date_format:Y-m-d'],
            'schedules.*.is_all_day' => ['required', 'boolean'],
            'schedules.*.start_time' => ['nullable', 'date_format:H:i,H:i:s'],
            'schedules.*.end_time' => ['nullable', 'date_format:H:i,H:i:s'],
        ];
    }

    public static function normalize(array $rows): array
    {
        $result = [];
        foreach ($rows as $i => $row) {
            $all = (bool) $row['is_all_day'];
            $from = $row['start_date'];
            $to = $row['end_date'];
            $start = $row['start_time'] ?? null;
            $end = $row['end_time'] ?? null;
            if ($from > $to || ($all && ($start || $end)) || (! $all && (! $start || (! $end && $from !== $to)))) {
                throw ValidationException::withMessages(['schedules' => 'Check session '.($i + 1).'. Timed sessions need a start time and an end time when spanning dates. All-day sessions use dates only.']);
            }
            $result[] = ['starts_at' => $from.' '.($all ? '00:00:00' : str_pad($start, 8, ':00')), 'ends_at' => $all ? $to.' 23:59:59' : ($end ? $to.' '.str_pad($end, 8, ':00') : null), 'is_all_day' => $all];
        }
        usort($result, fn ($a, $b) => $a['starts_at'] <=> $b['starts_at']);
        $previous = null;
        foreach ($result as $row) {
            if (($previous && ($row['starts_at'] === $previous['starts_at'] || $row['starts_at'] < $previous['ends_at'])) || ($row['ends_at'] && $row['ends_at'] <= $row['starts_at'])) {
                throw ValidationException::withMessages(['schedules' => 'Sessions must end after they start and cannot overlap.']);
            }
            $previous = $row;
        }

        return $result;
    }

    public function details(): array
    {
        return ['start_date' => $this->starts_at->toDateString(), 'end_date' => ($this->ends_at ?? $this->starts_at)->toDateString(),
            'is_all_day' => $this->is_all_day, 'start_time' => $this->is_all_day ? null : $this->starts_at->toTimeString(), 'end_time' => $this->is_all_day ? null : $this->ends_at?->toTimeString()];
    }
}
