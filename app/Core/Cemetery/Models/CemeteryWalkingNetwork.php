<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Model;

class CemeteryWalkingNetwork extends Model
{
    use BelongsToMunicipality;

    protected $table = 'cemetery_map_walking_networks';

    protected $primaryKey = 'cemetery_site_id';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $guarded = [];

    protected $casts = ['markers' => 'array', 'walkways' => 'array', 'version' => 'integer'];
}
