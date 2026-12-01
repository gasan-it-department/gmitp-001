<?php

namespace App\External\Api\Request\Cemetery\Maps;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveMapLocationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('cemetery.maps.manage');
    }

    public function rules(): array
    {
        return ['kind' => ['required', Rule::in(['site', 'section', 'block', 'plot'])], 'target_id' => ['required', 'ulid'], 'points' => [$this->isMethod('DELETE') ? 'nullable' : 'required', 'array', 'max:256'], 'version' => ['required', 'integer', 'min:0'], 'reason' => ['required', 'string', 'max:1000', 'regex:/\S/'], 'municipal_id' => ['prohibited'], 'cemetery_site_id' => ['prohibited'], 'updated_by' => ['prohibited'], 'created_by' => ['prohibited'], 'crs' => ['prohibited']];
    }
}
