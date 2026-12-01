<?php

namespace App\Core\Cemetery\Actions\ServiceRequests;

use App\Core\Cemetery\Enums\CemeteryServiceRequestType;
use App\Core\Cemetery\Enums\IntermentEndType;
use App\Core\Cemetery\Models\CemeteryServiceRequest;
use App\Core\Cemetery\Models\Interment;

class GetClosureAuthorizationAction
{
    public function execute(string $municipalId, string $intermentId): ?CemeteryServiceRequest
    {
        $interment = Interment::forMunicipality($municipalId)
            ->ended()
            ->whereNull('voided_at')
            ->whereIn('end_type', [IntermentEndType::EXHUMED->value, IntermentEndType::TRANSFERRED_OUT->value])
            ->findOrFail($intermentId);

        $requestType = $interment->end_type === IntermentEndType::EXHUMED->value
            ? CemeteryServiceRequestType::EXHUMATION
            : CemeteryServiceRequestType::TRANSFER_OUT;

        return $interment->serviceRequests()
            ->forMunicipality($municipalId)
            ->where('request_type', $requestType->value)
            ->latest()
            ->latest('id')
            ->first();
    }
}
