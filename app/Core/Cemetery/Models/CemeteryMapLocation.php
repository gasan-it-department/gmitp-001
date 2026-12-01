<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

class CemeteryMapLocation extends Model
{
    use BelongsToMunicipality, HasUlids;

    protected $guarded = [];

    protected $casts = ['points' => 'array', 'version' => 'integer'];
}
