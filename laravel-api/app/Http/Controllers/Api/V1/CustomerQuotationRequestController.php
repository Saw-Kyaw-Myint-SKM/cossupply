<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\QuotationRequestStatus;
use App\Enums\QuotationVersionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\MatchQuotationImportRequest;
use App\Http\Requests\Api\V1\StoreQuotationRequestRequest;
use App\Http\Resources\QuotationRequestResource;
use App\Http\Resources\QuotationVersionSummaryResource;
use App\Http\Traits\PaginationMeta;
use App\Models\Customer;
use App\Models\QuotationRequest;
use App\Services\Catalog\ProductMatcher;
use App\Services\Quotation\QuotationRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Customer-facing quotation request API (LogicFlow §5).
 *
 * Request identity comes exclusively from the authenticated customer;
 * ownership is enforced server-side on every read. Items arrive as
 * product_id/quantity pairs from the cart and are snapshotted from the
 * source products.
 */
class CustomerQuotationRequestController extends Controller
{
    use PaginationMeta;

    public function __construct(
        private readonly QuotationRequestService $quotationRequests,
        private readonly ProductMatcher $matcher,
    ) {}

    /**
     * List the authenticated customer's own quotation requests, newest
     * first.
     *
     * Optional filters (`status`, `from`, `to`) narrow the page without
     * changing the ownership scope or the newest-first order. `from`/`to` are
     * calendar dates on `created_at`, matching the date the customer submitted
     * the request.
     */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'status' => ['nullable', Rule::in(QuotationRequestStatus::values())],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => [
                'nullable',
                'date_format:Y-m-d',
                Rule::when($request->filled('from'), ['after_or_equal:from']),
            ],
        ]);

        /** @var Customer $customer */
        $customer = $request->user();

        $query = QuotationRequest::query()
            ->where('customer_id', $customer->id)
            ->withCount('items')
            ->with('currentQuotation');

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (isset($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }

        if (isset($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }

        $requests = $query
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 15);

        return $this->successResponse([
            'quotation_requests' => $requests->getCollection()
                ->map(fn (QuotationRequest $quotationRequest): array => [
                    'id' => $quotationRequest->id,
                    'quotation_number' => $quotationRequest->quotation_number,
                    'status' => $quotationRequest->status->value,
                    'customer_name' => $quotationRequest->customer_name,
                    'phone' => $quotationRequest->phone,
                    'city' => $quotationRequest->city,
                    'township' => $quotationRequest->township,
                    'item_count' => $quotationRequest->items_count,
                    'current_quotation' => $quotationRequest->currentQuotation !== null
                        ? (new QuotationVersionSummaryResource($quotationRequest->currentQuotation))->resolve()
                        : null,
                    'current_quotation_id' => $quotationRequest->currentQuotation?->id,
                    'current_version' => $quotationRequest->currentQuotation?->version,
                    'current_status' => $quotationRequest->currentQuotation?->status->value,
                    'valid_until' => $quotationRequest->currentQuotation?->valid_until?->toDateString(),
                    'is_expired' => $this->isExpired($quotationRequest),
                    'created_at' => $quotationRequest->created_at?->toIso8601String(),
                ])
                ->all(),
            'meta' => $this->paginationMeta($requests),
        ]);
    }

    /**
     * The request is expired when it is already terminal, or when the
     * current version's validity date has passed.
     */
    private function isExpired(QuotationRequest $quotationRequest): bool
    {
        $current = $quotationRequest->currentQuotation;

        return $quotationRequest->status === QuotationRequestStatus::EXPIRED
            || ($current !== null && (
                $current->status === QuotationVersionStatus::EXPIRED
                || $current->isExpired()
            ));
    }

    /**
     * Preflight exact/possible catalog suggestions for parsed file rows.
     *
     * The customer preview is advisory only. The submit endpoint recomputes
     * the matches before persisting the reference rows.
     */
    public function matchImport(MatchQuotationImportRequest $request): JsonResponse
    {
        return $this->successResponse([
            'matches' => $this->matcher->matchRows($request->validated('rows')),
        ]);
    }

    /**
     * Submit a quotation request from the customer's cart.
     */
    public function store(StoreQuotationRequestRequest $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();

        $quotationRequest = $this->quotationRequests->submit($customer, $request->validated());

        return $this->successResponse(
            ['quotation_request' => new QuotationRequestResource($quotationRequest->load('items'))],
            'Quotation request submitted successfully.',
            201,
        );
    }
}
