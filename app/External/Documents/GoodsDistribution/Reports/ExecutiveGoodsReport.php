<?php

namespace App\External\Documents\GoodsDistribution\Reports;

use Dompdf\Dompdf;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

final class ExecutiveGoodsReport
{
    public function download(array $report, string $municipality, string $format): mixed
    {
        $f = $report['filters'];
        $o = $report['options'];
        $d = $report['distribution'];
        $i = $report['inventory'];
        $p = $report['disposals'];
        $tables = [
            'Overview' => [['Indicator', 'Value'], ['Municipality', $municipality], ['Undated receipts excluded from period totals', $i['pendingDates']], ['Generated', $report['asOf']], ['Period', $f['from'].' to '.$f['to']], ['Program', $o['programs'][$f['program_id'] ?? ''] ?? 'All'], ['Storage', $o['storage_locations'][$f['location_id'] ?? ''] ?? 'All'], ['Item', $o['items'][$f['item_id'] ?? ''] ?? 'All'], ['Barangay (distribution only)', $f['barangay'] ?? 'All'], ['Individual releases', $d['releases']], ['Distinct intended recipient IDs', $d['people']], ['Bulk dispatches with reports', $d['bulk']], ['Active entries on reporting dispatches (not unique people)', $d['entries'] ?? 'Unavailable'], ['Reporting dispatches without lists', $d['missing'] ?? 'Unavailable'], ['Closed dispatches (all areas)', $d['closed']], ['Open field dispatches now', $d['outstanding']], ['Pending disposals now', $p['pending'] ?? 'Unavailable'], ['Other disposal holds now', $p['held'] ?? 'Unavailable'], ['Completed disposals', $p['completed'] ?? 'Unavailable']],
            'Current stock' => [['Item', 'Unit', 'On hand', 'Reserved', 'Available', 'With staff']],
            'Expiry within 30 days and overdue' => [['Item', 'Program', 'Warehouse', 'Receipt', 'Batch', 'Expiry', 'Unit', 'On hand']],
            'Receipts excluding opening stock' => [['Item', 'Program', 'Unit', 'Received']],
            'Distributions' => [['Month', 'Program', 'Barangay', 'Item', 'Unit', 'Individual', 'Bulk', 'Total']],
            'Disposals' => [['Item', 'Program', 'Reason', 'Unit', 'Disposed']]];
        foreach ($i['stock'] as $r) {
            $tables['Current stock'][] = [$o['items'][$r['id']], $r['base_unit'], (float) $r['balance'], (float) $r['reserved'], (float) $r['available'], (float) $r['with_staff']];
        }
        foreach ($i['expiry'] as $r) {
            $tables['Expiry within 30 days and overdue'][] = [$o['items'][$r->item_id], $o['programs'][$r->program_id] ?? 'Unassigned', $o['storage_locations'][$r->storage_location_id], $r->receipt_number, $r->batch_reference, $r->expires_on, $r->base_unit, (float) $r->quantity];
        }
        foreach ($i['received'] as $r) {
            $tables['Receipts excluding opening stock'][] = [$o['items'][$r->item_id], $o['programs'][$r->program_id] ?? 'Unassigned', $r->base_unit, (float) $r->quantity];
        }
        foreach ($d['rows'] as $r) {
            $tables['Distributions'][] = [$r['month'], $o['programs'][$r['program']], $r['place'], $o['items'][$r['item']], $r['unit'], (float) $r['individual'], (float) $r['bulk'], (float) $r['total']];
        }
        foreach ($p['lines'] ?? [] as $r) {
            $tables['Disposals'][] = [$o['items'][$r->item_id], $o['programs'][$r->program_id], $r->reason, $r->base_unit, (float) $r->quantity];
        }
        $file = 'goods-'.$f['from'].'-'.$f['to'].'.'.$format;
        if ($format === 'pdf') {
            $pdf = new Dompdf;
            $pdf->setPaper('a4', 'landscape');
            $pdf->loadHtml(view('executive.goods', compact('tables', 'municipality'))->render());
            $pdf->render();

            return response($pdf->output(), 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$file.'"', 'Cache-Control' => 'private, no-store']);
        }

        return response()->streamDownload(function () use ($tables) {
            $book = new Spreadsheet;
            foreach ($tables as $name => $rows) {
                $sheet = $name === 'Overview' ? $book->getActiveSheet() : $book->createSheet();
                $sheet->setTitle(substr($name, 0, 31))->freezePane('A2');
                foreach ($rows as $row => $values) {
                    foreach ($values as $col => $value) {
                        $sheet->setCellValueExplicit([$col + 1, $row + 1], $value ?? '', is_float($value) || is_int($value) ? DataType::TYPE_NUMERIC : DataType::TYPE_STRING);
                    }
                }
                $sheet->getStyle('A1:'.$sheet->getHighestColumn().'1')->getFont()->setBold(true);
                foreach (range('A', $sheet->getHighestColumn()) as $col) {
                    $sheet->getColumnDimension($col)->setAutoSize(true);
                }
            }
            (new Xlsx($book))->save('php://output');
            $book->disconnectWorksheets();
        }, $file, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Cache-Control' => 'private, no-store']);
    }
}
