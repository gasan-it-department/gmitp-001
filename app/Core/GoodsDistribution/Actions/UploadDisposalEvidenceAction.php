<?php

namespace App\Core\GoodsDistribution\Actions;

use App\Core\GoodsDistribution\Models\Disposal;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

final class UploadDisposalEvidenceAction
{
    public function execute(Disposal $d, UploadedFile $file): Media
    {
        $disk = config('goods_distribution.document_disk');
        $config = config('filesystems.disks.'.$disk);
        if (! is_array($config)) {
            throw new \DomainException('Configure a valid evidence disk.');
        }

        return $d->addMedia($file)->usingFileName(Str::ulid().'.'.$file->extension())
            ->withCustomProperties(['goods_distribution_path_version' => 1])
            ->addCustomHeaders(['visibility' => $config['visibility'] ?? 'private'])->toMediaCollection('disposal_evidence', $disk);
    }
}
