<?php

namespace App\External\Api\Request\GoodsDistribution;

use App\Core\GoodsDistribution\Enums\DisposalMethod;
use App\Core\GoodsDistribution\Enums\DisposalReason;
use App\Core\GoodsDistribution\Enums\DisposalStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class DisposalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('goods_distribution.disposals.view');
    }

    public function rules(): array
    {
        $command = $this->route('command');
        if ($this->isMethod('get')) {
            $id = $command === 'batches' ? ['required', 'ulid'] : ['nullable', 'ulid'];

            return ['program_id' => $id, 'storage_location_id' => $id, 'disposal_id' => ['nullable', 'ulid'], 'search' => ['nullable', 'string', 'max:100'], 'page' => ['nullable', 'integer', 'min:1'], 'status' => ['nullable', Rule::enum(DisposalStatus::class)], 'reason' => ['nullable', Rule::enum(DisposalReason::class)], 'from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d']];
        }

        return ['operation_key' => ['required', 'uuid'], 'version' => [$command === 'create' ? 'nullable' : 'required', 'integer', 'min:1']] + match ($command) {
            'create','update' => ['program_id' => 'required|ulid', 'storage_location_id' => 'required|ulid', 'external_reference' => 'nullable|string|max:150', 'remarks' => 'nullable|string|max:2000', 'safe' => 'sometimes|boolean', 'lines' => 'sometimes|array|max:100', 'lines.*' => 'array:stock_receipt_line_id,quantity,reason,reason_details', 'lines.*.stock_receipt_line_id' => 'required|ulid|distinct', 'lines.*.quantity' => 'nullable|string|max:16', 'lines.*.reason' => ['nullable', Rule::enum(DisposalReason::class)], 'lines.*.reason_details' => 'nullable|string|max:500'],
            'return','cancel' => ['reason' => 'required|string|max:1000', 'safe' => 'sometimes|boolean'],
            'dispose' => ['actual_disposal_on' => 'required|date_format:Y-m-d|before_or_equal:today', 'disposal_method' => ['required', Rule::enum(DisposalMethod::class)], 'disposal_method_details' => 'required_if:disposal_method,other|nullable|string|max:500', 'responsible_person' => 'required|string|max:150', 'external_reference' => 'nullable|string|max:150', 'disposal_notes' => 'nullable|string|max:2000', 'confirmed' => 'accepted'],
            'attachment' => ['file' => 'required|file|mimes:pdf,jpeg,jpg,png|max:10240'],
            default => []
        };
    }
}
