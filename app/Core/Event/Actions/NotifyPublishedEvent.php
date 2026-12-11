<?php

namespace App\Core\Event\Actions;

use App\Core\Event\Models\Event;
use App\Shared\Aga\NotifyPublishedItem;

class NotifyPublishedEvent extends NotifyPublishedItem
{
    protected const MODEL = Event::class;
    protected const KIND = 'event';
}
