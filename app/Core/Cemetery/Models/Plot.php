<?php

namespace App\Core\Cemetery\Models;

use App\Core\Cemetery\Enums\PlotLeaseStatus;
use App\Core\Cemetery\Enums\PlotOccupancyMode;
use App\Core\Cemetery\Enums\PlotStatus;
use App\Core\Cemetery\Enums\PlotTypes;
use App\Core\Cemetery\Support\ApartmentRows;
use App\Core\Cemetery\Traits\BelongsToMunicipality;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Query\JoinClause;
use Spatie\Activitylog\Models\Activity;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

class Plot extends Model
{
    use BelongsToMunicipality, LogsActivity, SoftDeletes;

    protected $table = 'cemetery_plots';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'municipal_id',
        'cemetery_site_id',
        'block_id',
        'parent_plot_id',
        'name',
        'type',
        'status',
        'occupancy_mode',
        'row',
        'level',
        'position',
        'capacity',
        'area_sqm',
    ];

    protected $casts = [
        'type' => PlotTypes::class,
        'status' => PlotStatus::class,
        'occupancy_mode' => PlotOccupancyMode::class,
        'level' => 'integer',
        'capacity' => 'integer',
        'area_sqm' => 'decimal:2',
    ];

    public function block(): BelongsTo
    {
        return $this->belongsTo(Block::class, 'block_id');
    }

    public function cemeterySite(): BelongsTo
    {
        return $this->belongsTo(CemeterySite::class, 'cemetery_site_id');
    }

    /**
     * Apartment parent/child grouping. Standard plots stay parentless even
     * when they allow shared occupancy.
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(Plot::class, 'parent_plot_id');
    }

    /**
     * Child niches of an apartment parent. Ordered by level for detail views.
     */
    public function slots(): HasMany
    {
        return $this->hasMany(Plot::class, 'parent_plot_id')
            ->orderBy('level');
    }

    public function interments(): HasMany
    {
        return $this->hasMany(Interment::class, 'plot_id');
    }

    public function intermentHistory(): HasMany
    {
        return $this->hasMany(Interment::class, 'plot_id');
    }

    public function leases(): HasMany
    {
        return $this->hasMany(PlotLease::class, 'plot_id');
    }

    public function activeLease(): HasOne
    {
        return $this->hasOne(PlotLease::class, 'plot_id')
            ->where('status', PlotLeaseStatus::ACTIVE->value)
            ->latestOfMany();
    }

    /**
     * Current interment on this leaf/slot. Exhumation soft-deletes the row,
     * so the SoftDeletes scope surfaces only the active occupant.
     * `latestOfMany` guards against any legacy duplicates.
     */
    public function activeInterment(): HasOne
    {
        return $this->hasOne(Interment::class, 'plot_id')->active()->latestOfMany();
    }

    public function activities(): MorphMany
    {
        return $this->morphMany(Activity::class, 'subject');
    }

    /**
     * Canonical slot identifier for UI display (SR-7).
     *   {name}                          when no level
     *   {name}-L{level}                 when stacked
     *   {name}-L{level}-{position}      when a grid position is also set
     *
     * Example: "A-12", "A-12-L3", "A-12-L3-LEFT".
     */
    public function slotLabel(): Attribute
    {
        return Attribute::make(
            get: function (): string {
                $label = (string) $this->name;

                if ($this->type === PlotTypes::APARTMENT_NICHE && $this->level !== null) {
                    if ($this->level > 0 && filled($this->row) && filled($this->position)) {
                        $tier = $this->tierLabel();

                        $position = (string) $this->position;
                        $showRow = $this->row !== 'R1' || app(ApartmentRows::class)->needsRowLabel($this);
                        $code = $showRow ? $this->row.'-'.$position : preg_replace('/^N(?=[0-9]+$)/', '', $position);

                        return $label.' · '.$tier.'-'.$code;
                    }

                    $parts = ['F'.$this->level];

                    if (filled($this->row)) {
                        $parts[] = (string) $this->row;
                    }

                    if (filled($this->position)) {
                        $parts[] = (string) $this->position;
                    }

                    return $label.'-'.implode('-', $parts);
                }

                if ($this->level !== null) {
                    $label .= '-L'.$this->level;
                }

                if (filled($this->position)) {
                    $label .= '-'.$this->position;
                }

                return $label;
            }
        );
    }

    public function tierLabel(): ?string
    {
        $floor = (int) $this->level;
        $tier = '';
        while ($floor > 0) {
            $floor--;
            $tier = chr(65 + $floor % 26).$tier;
            $floor = intdiv($floor, 26);
        }

        return $tier === '' ? null : $tier;
    }

    public function scopeInInventoryOrder(Builder $query): void
    {
        $query->leftJoin('cemetery_blocks', fn (JoinClause $join) => $join
            ->on('cemetery_blocks.id', '=', 'cemetery_plots.block_id')
            ->on('cemetery_blocks.municipal_id', '=', 'cemetery_plots.municipal_id')
            ->whereNull('cemetery_blocks.deleted_at'))
            ->leftJoin('cemetery_sections', fn (JoinClause $join) => $join
                ->on('cemetery_sections.id', '=', 'cemetery_blocks.section_id')
                ->on('cemetery_sections.municipal_id', '=', 'cemetery_plots.municipal_id')
                ->on('cemetery_sections.cemetery_site_id', '=', 'cemetery_plots.cemetery_site_id')
                ->whereNull('cemetery_sections.deleted_at'));

        $this->orderByNumberedName($query, 'cemetery_sections.name');
        $query->orderBy('cemetery_sections.id');
        $this->orderByNumberedName($query, 'cemetery_blocks.name');
        $query->orderBy('cemetery_blocks.id');
        $this->orderByNumberedName($query, 'cemetery_plots.name');
        $query->orderBy('cemetery_plots.level');
        $this->orderByNumberedName($query, 'cemetery_plots.row');
        $this->orderByNumberedName($query, 'cemetery_plots.position');
        $query->orderBy('cemetery_plots.id');
    }

    private function orderByNumberedName(Builder $query, string $column): void
    {
        $name = "LOWER($column)";
        $query->orderByRaw("$column IS NULL");

        switch ($query->getConnection()->getDriverName()) {
            case 'pgsql':
                $query->orderByRaw("SUBSTRING($name FROM '^[^0-9]*')")
                    ->orderByRaw("COALESCE(CAST(SUBSTRING($name FROM '[0-9]+') AS NUMERIC), 0)");
                break;
            case 'sqlite':
                // SQLite has no regex extraction; find the first digit and cast from there.
                $offsets = array_map(fn (int $digit) => "COALESCE(NULLIF(INSTR($name, '$digit'), 0), LENGTH($name) + 1)", range(0, 9));
                $offset = 'MIN('.implode(', ', $offsets).')';
                $query->orderByRaw("SUBSTR($name, 1, $offset - 1)")
                    ->orderByRaw("CAST(SUBSTR($name, $offset) AS INTEGER)");
                break;
        }

        $query->orderByRaw($name);
    }

    public function scopeOrWhereNicheLabel(Builder $query, string $search): void
    {
        if (! preg_match('/^(?:(.+?)\s*·\s*)?([A-Z]{1,2})-(?:([^-]+)-)?([^-]+)$/ui', trim($search), $match)) {
            return;
        }

        $level = 0;
        foreach (str_split(strtoupper($match[2])) as $letter) {
            $level = $level * 26 + ord($letter) - 64;
        }
        $position = strtoupper($match[4]);
        $query->orWhere(fn (Builder $slot) => $slot
            ->where('cemetery_plots.type', PlotTypes::APARTMENT_NICHE->value)
            ->whereNotNull('cemetery_plots.parent_plot_id')
            ->when($match[1] !== '', fn ($q) => $q->whereRaw('LOWER(cemetery_plots.name) = ?', [mb_strtolower(trim($match[1]))]))
            ->where('cemetery_plots.level', $level)
            ->where('cemetery_plots.row', strtoupper($match[3] ?: 'R1'))
            ->where('cemetery_plots.position', $match[3] === '' && ctype_digit($position) ? 'N'.$position : $position));
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly([
                'cemetery_site_id',
                'block_id',
                'parent_plot_id',
                'name',
                'type',
                'status',
                'occupancy_mode',
                'row',
                'level',
                'position',
                'capacity',
                'area_sqm',
            ])
            ->logOnlyDirty()
            ->dontLogEmptyChanges()
            ->useLogName('cemetery_plot');
    }
}
