<?php

return [
    'map_disk' => env('CEMETERY_MAP_DISK', 'local'),
    'locator_view_bounds' => [
        // Approximate navigation extent [west, south, east, north], not a municipal boundary.
        'gasan-4905' => [121.78, 13.23, 121.99, 13.40],
    ],
    'locator_streets' => [
        'url' => env('CEMETERY_STREET_TILE_URL', 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
        'attribution' => env('CEMETERY_STREET_TILE_ATTRIBUTION', '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'),
        'maxNativeZoom' => (int) env('CEMETERY_STREET_TILE_MAX_NATIVE_ZOOM', 19),
    ],
];
