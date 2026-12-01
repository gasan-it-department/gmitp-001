<?php

namespace App\Core\Cemetery\Support;

use Illuminate\Validation\ValidationException;

final class MapGeometry
{
    public static function validate(array $points): void
    {
        $fail = fn () => throw ValidationException::withMessages(['points' => 'Use a pin or a non-crossing polygon with 3 to 256 distinct corners, in [longitude, latitude] order.']);
        $n = count($points);
        if (! array_is_list($points) || ! $n || $n === 2 || $n > 256) {
            $fail();
        }
        foreach ($points as $p) {
            if (! is_array($p) || ! array_is_list($p) || count($p) !== 2 || ! is_numeric($p[0]) || ! is_numeric($p[1]) || ! is_finite((float) $p[0]) || ! is_finite((float) $p[1]) || abs($p[0]) > 180 || abs($p[1]) > 85.05112878) {
                $fail();
            }
        }
        if ($n === 1) {
            return;
        }
        $minX = min(array_column($points, 0));
        $minY = min(array_column($points, 1));
        $w = max(array_column($points, 0)) - $minX;
        $h = max(array_column($points, 1)) - $minY;
        if ($w <= 0 || $h <= 0 || $w > 180) {
            $fail();
        }
        $p = array_map(fn ($v) => [($v[0] - $minX) / $w, ($v[1] - $minY) / $h], $points);
        $area = 0;
        for ($i = 0; $i < $n; $i++) {
            $a = $p[$i];
            $b = $p[($i + 1) % $n];
            if (hypot($a[0] - $b[0], $a[1] - $b[1]) < 1e-8) {
                $fail();
            }
            $area += $a[0] * $b[1] - $b[0] * $a[1];
            for ($j = $i + 1; $j < $n; $j++) {
                if ($j === $i + 1 || ($i === 0 && $j === $n - 1)) {
                    continue;
                }
                $c = $p[$j];
                $d = $p[($j + 1) % $n];
                $cross = fn ($x, $y, $z) => ($y[0] - $x[0]) * ($z[1] - $x[1]) - ($y[1] - $x[1]) * ($z[0] - $x[0]);
                if (max($a[0], $b[0]) < min($c[0], $d[0]) || max($c[0], $d[0]) < min($a[0], $b[0]) || max($a[1], $b[1]) < min($c[1], $d[1]) || max($c[1], $d[1]) < min($a[1], $b[1])) {
                    continue;
                }
                if ($cross($a, $b, $c) * $cross($a, $b, $d) <= 0 && $cross($c, $d, $a) * $cross($c, $d, $b) <= 0) {
                    $fail();
                }
            }
        }
        if (abs($area) < 1e-8) {
            $fail();
        }
    }

    public static function contains(array $polygon, array $point): bool
    {
        $inside = false;
        for ($i = 0, $j = count($polygon) - 1; $i < count($polygon); $j = $i++) {
            [$xi, $yi] = $polygon[$i];
            [$xj, $yj] = $polygon[$j];
            if (($yi > $point[1]) !== ($yj > $point[1]) && $point[0] < ($xj - $xi) * ($point[1] - $yi) / ($yj - $yi) + $xi) {
                $inside = ! $inside;
            }
        }

        return $inside;
    }
}
