<?php

namespace App\Core\GoodsDistribution\Enums;

enum DisposalStatus: string
{
    case Draft = 'draft';
    case Pending = 'pending';
    case Returned = 'returned';
    case Approved = 'approved';
    case Disposed = 'disposed';
    case Cancelled = 'cancelled';

    public const HELD = ['pending', 'returned', 'approved'];
}
