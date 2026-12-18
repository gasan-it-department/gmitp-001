<?php

namespace App\Core\GoodsDistribution\Models;

final class DisposalLine extends GoodsModel
{
    protected $table = 'gd_disposal_lines';

    protected $casts = ['quantity' => 'decimal:3'];

    protected static function booted(): void
    {
        self::updating(fn () => throw new \DomainException('Replace disposal lines rather than editing them.'));
        self::deleting(fn () => throw new \DomainException('Disposal lines cannot be deleted.'));
    }
}
