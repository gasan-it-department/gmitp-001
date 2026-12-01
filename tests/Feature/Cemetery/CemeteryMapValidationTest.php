<?php

namespace Tests\Feature\Cemetery;

use App\Core\Cemetery\Support\MapGeometry;
use App\External\Api\Request\Cemetery\Maps\SaveWalkingNetworkRequest;
use App\External\Api\Request\Cemetery\Maps\StoreMapBackgroundRequest;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class CemeteryMapValidationTest extends TestCase
{
    public function test_walking_network_validates_geographic_coordinates_and_allows_an_empty_network(): void
    {
        $rules = (new SaveWalkingNetworkRequest)->rules();
        $empty = ['version' => 0, 'reason' => 'Pilot setup', 'markers' => [], 'walkways' => [], 'plot_access' => []];
        $this->assertTrue(Validator::make($empty, $rules)->passes());
        $gate = ['id' => (string) Str::uuid(), 'kind' => 'gate', 'label' => 'Main Gate', 'point' => [121.85, 13.318]];
        $junction = ['id' => (string) Str::uuid(), 'kind' => 'junction', 'label' => 'Junction', 'point' => [121.85, 13.319]];
        $edge = ['id' => (string) Str::uuid(), 'start_id' => $gate['id'], 'end_id' => $junction['id'], 'points' => []];
        $this->assertTrue(Validator::make([...$empty, 'markers' => [$gate, $junction], 'walkways' => [$edge]], $rules)->passes());
        $validator = Validator::make([
            ...$empty,
            'markers' => [[...$gate, 'point' => [13.318, 121.85]]],
            'walkways' => [[...$edge, 'points' => [[181, 13.319]]]],
        ], $rules);
        $this->assertTrue($validator->fails());
        $this->assertTrue($validator->errors()->has('markers.0.point.1'));
        $this->assertTrue($validator->errors()->has('walkways.0.points.0.0'));
    }

    public function test_valid_pin_and_polygon_coordinates(): void
    {
        MapGeometry::validate([[121.85, 13.318]]);
        MapGeometry::validate([[121, 13], [122, 13], [122, 14], [121, 14]]);
        $this->assertTrue(MapGeometry::contains([[121, 13], [122, 13], [122, 14], [121, 14]], [121.5, 13.5]));
    }

    public function test_crossing_polygon_is_rejected(): void
    {
        $this->expectException(ValidationException::class);
        MapGeometry::validate([[121, 13], [122, 14], [121, 14], [122, 13]]);
    }

    public function test_geojson_validation_rejects_malformed_features_without_server_errors(): void
    {
        foreach ([null, 'invalid', ['geometry' => 'invalid'], ['geometry' => ['type' => 'Polygon', 'coordinates' => 'invalid']], ['geometry' => ['type' => 'Polygon', 'coordinates' => [[[121, 13], [122, 14]]]]]] as $feature) {
            $request = new StoreMapBackgroundRequest;
            $request->merge(['name' => 'Reference', 'category' => 'clean', 'format' => 'geojson', 'features' => ['type' => 'FeatureCollection', 'features' => [$feature]], 'attribution' => 'LGU', 'local_only' => true, 'rights_confirmed' => true]);
            $validator = Validator::make($request->all(), $request->rules());
            foreach ($request->after() as $callback) {
                $validator->after($callback);
            }
            $this->assertTrue($validator->fails());
            $this->assertTrue($validator->errors()->has('features'));
        }
    }

    public function test_geojson_simple_closed_polygon_is_accepted(): void
    {
        $request = new StoreMapBackgroundRequest;
        $request->merge(['name' => 'Reference', 'category' => 'clean', 'format' => 'geojson', 'features' => ['type' => 'FeatureCollection', 'features' => [['type' => 'Feature', 'geometry' => ['type' => 'Polygon', 'coordinates' => [[[121, 13], [122, 13], [122, 14], [121, 13]]]]]]], 'attribution' => 'LGU', 'local_only' => true, 'rights_confirmed' => true]);
        $validator = Validator::make($request->all(), $request->rules());
        foreach ($request->after() as $callback) {
            $validator->after($callback);
        }
        $this->assertFalse($validator->fails(), $validator->errors()->toJson());
    }
}
