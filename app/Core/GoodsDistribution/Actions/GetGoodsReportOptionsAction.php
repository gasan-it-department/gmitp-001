<?php

namespace App\Core\GoodsDistribution\Actions;

use Illuminate\Support\Facades\DB;

final class GetGoodsReportOptionsAction
{
    public function execute(string $municipalId): array
    {
        $options = [];
        foreach (['programs', 'items', 'storage_locations'] as $table) {
            $options[$table] = DB::table('gd_'.$table)->where('municipal_id', $municipalId)->orderBy('name')->get(['id', 'code', 'name'])->mapWithKeys(fn ($r) => [$r->id => $r->name.' ('.$r->code.')'])->all();
        }

        return $options;
    }
}
