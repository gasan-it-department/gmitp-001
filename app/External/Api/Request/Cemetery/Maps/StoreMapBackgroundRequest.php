<?php

namespace App\External\Api\Request\Cemetery\Maps;

use App\Core\Cemetery\Support\MapGeometry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMapBackgroundRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('cemetery.maps.manage');
    }

    public function rules(): array
    {
        return ['name' => ['required', 'string', 'max:150'], 'category' => ['required', Rule::in(['clean', 'satellite'])], 'format' => ['required', Rule::in(['image', 'geojson'])], 'image' => ['required_if:format,image', 'nullable', 'file', 'mimes:png,webp', 'max:10240', 'dimensions:max_width=8192,max_height=8192'], 'bounds' => ['required_if:format,image', 'nullable', 'array', 'size:4'], 'bounds.*' => ['numeric'], 'features' => ['required_if:format,geojson', 'nullable', 'array'], 'attribution' => ['required', 'string', 'max:2000'], 'local_only' => ['required', 'boolean'], 'rights_confirmed' => ['required', 'accepted'], 'municipal_id' => ['prohibited'], 'cemetery_site_id' => ['prohibited'], 'active' => ['prohibited']];
    }

    public function after(): array
    {
        return [function ($validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            if ($this->input('format') === 'image') {
                if (! array_is_list($this->input('bounds'))) {
                    $validator->errors()->add('bounds', 'Bounds must be an ordered list: west, south, east, north.');

                    return;
                }
                [$w, $s, $e, $n] = $this->input('bounds');
                if ($w >= $e || $s >= $n || $w < -180 || $e > 180 || $s < -85.05112878 || $n > 85.05112878 || $e - $w > 180) {
                    $validator->errors()->add('bounds', 'Use valid west, south, east, north WGS84 bounds.');
                }
                $size = @getimagesize($this->file('image')->getRealPath());
                if (! $size || $size[0] * $size[1] > 40000000) {
                    $validator->errors()->add('image', 'Image must be at most 40 megapixels.');
                }
            } else {
                $data = $this->input('features');
                if (($data['type'] ?? '') !== 'FeatureCollection' || ! is_array($data['features'] ?? null) || ! array_is_list($data['features']) || count($data['features']) > 2000 || strlen(json_encode($data)) > 2000000) {
                    $validator->errors()->add('features', 'Use a GeoJSON FeatureCollection up to 2 MB and 2000 polygons.');

                    return;
                }
                foreach ($data['features'] as $feature) {
                    if (! is_array($feature) || ! is_array($feature['geometry'] ?? null)) {
                        $validator->errors()->add('features', 'Invalid GeoJSON feature.');
                        break;
                    }
                    $geometry = $feature['geometry'] ?? [];
                    if (($geometry['type'] ?? '') !== 'Polygon' || ! is_array($geometry['coordinates'] ?? null) || ! array_is_list($geometry['coordinates']) || count($geometry['coordinates']) !== 1) {
                        $validator->errors()->add('features', 'Only simple Polygon features are supported.');
                        break;
                    }
                    $ring = $geometry['coordinates'][0];
                    if (! is_array($ring) || count($ring) < 4 || $ring[0] !== end($ring)) {
                        $validator->errors()->add('features', 'Polygon rings must be closed.');
                        break;
                    }
                    array_pop($ring);
                    try {
                        MapGeometry::validate($ring);
                    } catch (\Illuminate\Validation\ValidationException) {
                        $validator->errors()->add('features', 'A polygon has invalid coordinates or crossing edges.');
                        break;
                    }
                }
            }
        }];
    }
}
