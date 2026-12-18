<?php

namespace App\Core\GoodsDistribution\Enums;

enum DisposalReason: string
{
    case Expired = 'expired';
    case Damaged = 'damaged';
    case Spoiled = 'spoiled';
    case Contaminated = 'contaminated';
    case Infested = 'infested';
    case Other = 'other';

}
