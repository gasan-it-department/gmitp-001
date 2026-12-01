<?php

namespace App\External\Api\Controllers\Cemetery\Interments;

use App\Core\Cemetery\Actions\ServiceRequests\GetClosureAuthorizationAction;
use App\Core\Cemetery\Enums\CemeteryServiceRequestConsentMethod;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ClosureAuthorizationController extends Controller
{
    public function __construct(private GetClosureAuthorizationAction $getAuthorization) {}

    public function show(string $municipality, string $intermentId): JsonResponse
    {
        $authorization = $this->getAuthorization->execute(app('municipal_id'), $intermentId);
        $media = $authorization?->getFirstMedia('authorization_evidence');

        return response()->json([
            'data' => $authorization ? [
                'request_type' => $authorization->request_type->label(),
                'requester_name' => $authorization->requesting_party_name,
                'requester_relationship' => $authorization->requesting_party_relationship,
                'leaseholder_name' => $authorization->leaseholder_name_snapshot,
                'requester_is_leaseholder' => $authorization->requester_is_leaseholder,
                'consent_confirmed' => $authorization->leaseholder_consent_method === CemeteryServiceRequestConsentMethod::NOT_APPLICABLE
                    ? null
                    : $authorization->leaseholder_consent_confirmed,
                'consent_method' => $authorization->leaseholder_consent_method?->label(),
                'consent_reference' => $authorization->leaseholder_consent_reference,
                'notes' => $authorization->notes,
                'evidence' => $media ? [
                    'url' => route('cemetery.admin.interments.authorization.evidence', [$municipality, $intermentId]),
                    'name' => $media->file_name,
                ] : null,
            ] : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function evidence(Request $request, string $municipality, string $intermentId): BinaryFileResponse
    {
        $authorization = $this->getAuthorization->execute(app('municipal_id'), $intermentId);
        $media = $authorization?->getFirstMedia('authorization_evidence');
        abort_unless($media && $media->disk === 'local' && is_file($media->getPath()), 404);

        $canPreview = in_array($media->mime_type, ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], true);
        $headers = [
            'Content-Type' => $canPreview ? $media->mime_type : 'application/octet-stream',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ];

        return $request->boolean('download') || ! $canPreview
            ? response()->download($media->getPath(), $media->file_name, $headers)
            : response()->file($media->getPath(), $headers);
    }
}
