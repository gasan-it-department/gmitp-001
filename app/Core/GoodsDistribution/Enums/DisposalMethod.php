<?php

namespace App\Core\GoodsDistribution\Enums;

enum DisposalMethod: string
{
    case Destruction = 'destruction';
    case AuthorizedWasteCollection = 'authorized_waste_collection';
    case ReturnToSupplier = 'return_to_supplier';
    case Other = 'other';

}
