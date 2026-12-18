<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Dto\GoodsReportFiltersDto;
use App\Core\GoodsDistribution\Services\StockQuantityService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class GetDistributionStatisticsAction
{
    public const UNKNOWN = 'Multiple barangays / Unallocated';

    public function __construct(private StockQuantityService $qty) {}

    private function place(?string $name): string
    {
        $name = trim($name ?? '');

        return $name === '' ? self::UNKNOWN : mb_strtoupper($name);
    }

    public function execute(GoodsReportFiltersDto $f): array
    {
        $people = $requests = $dispatches = $places = $rows = $coverage = [];
        $add = function (string $date, string $program, string $item, string $unit, string $place, int $amount, string $channel) use (&$rows, &$places, $f) {
            $places[$place] = true;
            if ($f->barangay && $place !== $f->barangay) {
                return;
            }
            $month = substr($date, 0, 7);
            $key = json_encode([$month, $program, $item, $unit, $place], JSON_THROW_ON_ERROR);
            $rows[$key] ??= compact('month', 'program', 'item', 'unit', 'place') + ['individual' => 0, 'bulk' => 0];
            $rows[$key][$channel] += $amount;
        };

        $individual = $f->scope(DB::table('gd_distribution_requests as r')->join('gd_distribution_request_lines as l', 'l.distribution_request_id', '=', 'r.id'), 'r', 'l')
            ->where('r.status', 'released')->where('l.is_active', true)->whereBetween('r.actual_release_on', [$f->from, $f->to])
            ->select('r.id', 'r.program_id', 'r.actual_release_on', 'r.assisted_household_member_id', 'r.beneficiary_id', 'l.item_id', 'l.quantity', 'l.base_unit')
            ->selectRaw("coalesce(r.handover_snapshot,r.reviewed_snapshot)->>'barangay' as barangay, coalesce(r.handover_snapshot,r.reviewed_snapshot)->'subject'->>'beneficiary_id' as subject_id");
        foreach ($individual->cursor() as $line) {
            $place = $this->place($line->barangay);
            $add($line->actual_release_on, $line->program_id, $line->item_id, $line->base_unit, $place, $this->qty->parse($line->quantity, $line->base_unit), 'individual');
            if ($f->barangay && $place !== $f->barangay) {
                continue;
            }
            $requests[$line->id] = true;
            $identity = $line->subject_id ? 'b:'.$line->subject_id : ($line->assisted_household_member_id ? 'm:'.$line->assisted_household_member_id : 'b:'.$line->beneficiary_id);
            $people[$identity] = true;
        }

        // Remove reversed reports from their original date. A return to storage is never a distribution.
        $reports = $f->scope(DB::table('gd_bulk_dispatches as d')
            ->join('gd_bulk_dispatch_reconciliations as e', 'e.bulk_dispatch_id', '=', 'd.id')
            ->join('gd_bulk_dispatch_reconciliation_lines as detail', 'detail.reconciliation_id', '=', 'e.id')
            ->join('gd_stock_receipt_lines as l', 'l.id', '=', 'detail.stock_receipt_line_id'), 'd', 'l')
            ->where('e.municipal_id', $f->municipalId)->where('detail.municipal_id', $f->municipalId)
            ->where('e.kind', 'distribution')->whereNotExists(fn ($q) => $q->from('gd_bulk_dispatch_reconciliations as rev')->where('rev.municipal_id', $f->municipalId)->whereColumn('rev.reverses_reconciliation_id', 'e.id'))
            ->selectRaw('d.id,d.program_id,cast(d.destination_barangays as text) as destinations,e.occurred_on,l.item_id,l.base_unit,sum(detail.quantity) as quantity')
            ->groupBy('d.id', 'd.program_id', 'e.occurred_on', 'l.item_id', 'l.base_unit')->groupByRaw('cast(d.destination_barangays as text)')->get();
        $selected = $reports->filter(fn ($r) => $r->occurred_on >= $f->from && $r->occurred_on <= $f->to);
        $ids = $selected->pluck('id')->unique()->values();
        $hasLists = Schema::hasTable('gd_bulk_dispatch_recipient_lines');
        $lists = $hasLists ? DB::table('gd_bulk_dispatch_recipients as p')->where('p.municipal_id', $f->municipalId)->whereIn('p.bulk_dispatch_id', $ids)->where('p.status', 'active')
            ->leftJoin('gd_bulk_dispatch_recipient_lines as l', fn ($join) => $join->on('p.id', '=', 'l.recipient_id')->where('l.municipal_id', $f->municipalId)->where('l.is_active', true))
            ->get(['p.id', 'p.bulk_dispatch_id', 'p.barangay', 'p.received_on', 'l.item_id', 'l.quantity', 'l.base_unit']) : collect();
        $entries = $listed = $documented = [];
        foreach ($lists as $l) {
            $listed[$l->bulk_dispatch_id] = true;
            $place = $this->place($l->barangay);
            if ($f->itemId && $f->itemId !== $l->item_id) {
                continue;
            }
            if ($l->item_id && $l->barangay) {
                $key = $l->bulk_dispatch_id.':'.$l->item_id.':'.$l->base_unit;
                $documented[$key][$l->received_on ?? ''][$place] = ($documented[$key][$l->received_on ?? ''][$place] ?? 0) + $this->qty->parse($l->quantity, $l->base_unit);
            }
            if (! $f->barangay || $place === $f->barangay) {
                $entries[$l->id] = true;
            }
        }
        foreach ($reports->groupBy(fn ($r) => $r->id.':'.$r->item_id.':'.$r->base_unit) as $key => $group) {
            $docs = $documented[$key] ?? [];
            $total = $group->sum(fn ($r) => $this->qty->parse($r->quantity, $r->base_unit));
            $over = array_sum(array_map('array_sum', $docs)) > $total;
            foreach ($group as $r) {
                if ($r->occurred_on < $f->from || $r->occurred_on > $f->to) {
                    continue;
                }
                $destinations = json_decode($r->destinations, true, 512, JSON_THROW_ON_ERROR);
                $remaining = $this->qty->parse($r->quantity, $r->base_unit);
                $parts = $docs[$r->occurred_on] ?? [];
                if ($group->count() === 1) {
                    foreach ($docs[''] ?? [] as $place => $amount) {
                        $parts[$place] = ($parts[$place] ?? 0) + $amount;
                    }
                }
                if ($over || array_sum($parts) > $remaining) {
                    $parts = [];
                }
                $remaining -= array_sum($parts);
                $place = count($destinations) === 1 ? $this->place($destinations[0]) : self::UNKNOWN;
                if ($remaining) {
                    $parts[$place] = ($parts[$place] ?? 0) + $remaining;
                }
                foreach ($parts as $place => $amount) {
                    $add($r->occurred_on, $r->program_id, $r->item_id, $r->base_unit, $place, $amount, 'bulk');
                    if (! $f->barangay || $place === $f->barangay) {
                        $dispatches[$r->id] = true;
                    }
                }
            }
        }
        $bulk = $f->scope(DB::table('gd_bulk_dispatches as d')->join('gd_bulk_dispatch_lines as l', 'l.bulk_dispatch_id', '=', 'd.id'), 'd', 'l')->where('l.is_active', true);
        $outstanding = (clone $bulk)->where('d.status', 'dispatched')->distinct()->count('d.id');
        $closed = $bulk->where('d.status', 'closed')->whereDate('d.closed_at', '>=', $f->from)->whereDate('d.closed_at', '<=', $f->to)->distinct()->count('d.id');
        foreach ($rows as &$row) {
            $row['total'] = $this->qty->format($row['individual'] + $row['bulk']);
            foreach (['individual', 'bulk'] as $field) {
                $row[$field] = $this->qty->format($row[$field]);
            }
        }
        ksort($places);

        return ['releases' => count($requests), 'people' => count($people), 'bulk' => count($dispatches), 'entries' => $hasLists ? count($entries) : null, 'missing' => $hasLists ? count(array_diff_key($dispatches,$listed)) : null, 'outstanding' => $outstanding, 'closed' => $closed, 'places' => array_keys($places), 'rows' => array_values($rows)];
    }
}
