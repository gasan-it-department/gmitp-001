<?php

namespace App\Core\GoodsDistribution\Models;

use App\Core\Users\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;

final class Disposal extends GoodsModel implements HasMedia
{
    use InteractsWithMedia;

    protected $table = 'gd_disposals';

    protected $hidden = ['operation_history', 'submission_hash', 'submission_key'];

    protected $casts = ['operation_history' => 'array', 'version' => 'integer', 'approved_at' => 'datetime'];

    public function lines(): HasMany
    {
        return $this->hasMany(DisposalLine::class)->where('is_active', true)->orderBy('line_number');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('disposal_evidence')->acceptsMimeTypes(['application/pdf', 'image/jpeg', 'image/png']);
    }

    protected static function booted(): void
    {
        self::updating(function (self $record) {
            if (in_array($record->getOriginal('status'), ['disposed', 'cancelled'], true)) {
                throw new \DomainException('Completed disposals cannot be edited.');
            }
        });
        self::deleting(fn () => throw new \DomainException('Disposal records cannot be deleted.'));
    }
}
