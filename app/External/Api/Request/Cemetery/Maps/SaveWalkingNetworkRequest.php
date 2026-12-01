<?php

namespace App\External\Api\Request\Cemetery\Maps;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveWalkingNetworkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('cemetery.maps.manage');
    }

    public function rules(): array
    {
        return [
            'version' => ['required', 'integer', 'min:0'],
            'reason' => ['required', 'string', 'max:500'],
            'markers' => ['present', 'array', 'list', 'max:500'],
            'markers.*' => ['required', 'array:id,kind,label,note,point'],
            'markers.*.id' => ['required', 'uuid', 'distinct:ignore_case'],
            'markers.*.kind' => ['required', Rule::in(['gate', 'landmark', 'junction'])],
            'markers.*.label' => ['required', 'string', 'max:100'],
            'markers.*.note' => ['nullable', 'string', 'max:500'],
            'markers.*.point' => ['required', 'array', 'list', 'size:2'],
            'markers.*.point.0' => ['required', 'numeric', 'between:-180,180'],
            'markers.*.point.1' => ['required', 'numeric', 'between:-85.05112878,85.05112878'],
            'walkways' => ['present', 'array', 'list', 'max:1000'],
            'walkways.*' => ['required', 'array:id,start_id,end_id,points'],
            'walkways.*.id' => ['required', 'uuid', 'distinct:ignore_case'],
            'walkways.*.start_id' => ['required', 'uuid'],
            'walkways.*.end_id' => ['required', 'uuid'],
            'walkways.*.points' => ['present', 'array', 'list', 'max:128'],
            'walkways.*.points.*' => ['required', 'array', 'list', 'size:2'],
            'walkways.*.points.*.0' => ['required', 'numeric', 'between:-180,180'],
            'walkways.*.points.*.1' => ['required', 'numeric', 'between:-85.05112878,85.05112878'],
            'plot_access' => ['present', 'array', 'list', 'max:2000'],
            'plot_access.*' => ['required', 'array:plot_id,marker_id'],
            'plot_access.*.plot_id' => ['required', 'ulid', 'distinct:ignore_case'],
            'plot_access.*.marker_id' => ['required', 'uuid'],
        ];
    }
}
