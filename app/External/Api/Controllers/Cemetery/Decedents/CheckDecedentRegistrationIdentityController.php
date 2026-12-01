<?php

namespace App\External\Api\Controllers\Cemetery\Decedents;

use App\Core\Cemetery\Actions\Decedents\CheckDecedentRegistrationIdentityAction;
use App\External\Api\Request\Cemetery\Decedents\CheckDecedentRegistrationIdentityRequest;
use Illuminate\Http\JsonResponse;

class CheckDecedentRegistrationIdentityController
{
    public function __invoke(CheckDecedentRegistrationIdentityRequest $request, CheckDecedentRegistrationIdentityAction $check): JsonResponse
    {
        return response()->json($check->execute(app('municipal_id'), $request->validated()))->header('Cache-Control', 'private, no-store');
    }
}
