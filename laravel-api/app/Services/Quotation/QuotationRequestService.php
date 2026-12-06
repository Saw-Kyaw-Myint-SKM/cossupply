<?php

namespace App\Services\Quotation;

use App\Enums\IntakeChannel;
use App\Models\Admin;
use App\Models\Customer;
use App\Models\QuotationRequest;
use App\Services\Audit\AuditLogService;
use App\Services\Notification\NotificationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Creates a customer quotation request together with its original
 * immutable item snapshots (LogicFlow §5).
 *
 * `quotation_requests.customer_id` always comes from the authenticated
 * Customer and never from client input. Contact and delivery fields are
 * snapshotted exactly as submitted; product data is snapshotted from the
 * source product at insert time and never refreshed afterwards.
 */
class QuotationRequestService
{
    public function __construct(
        private readonly QuotationNumberGenerator $quotationNumbers,
        private readonly NotificationService $notifications,
        private readonly QuotationItemSnapshotService $itemSnapshots,
        private readonly QuotationRequestImportService $imports,
        private readonly AuditLogService $auditLogs,
    ) {}

    /**
     * Persist the quotation request and all item snapshots atomically.
     *
     * `items` is the FormRequest-validated list: each element carries only
     * `product_id`, optional `variant_id`, and `quantity`; every other item
     * field is derived server-side.
     *
     * @param  array<string, mixed>  $data
     */
    public function submit(Customer $customer, array $data): QuotationRequest
    {
        $request = DB::transaction(function () use ($customer, $data): QuotationRequest {
            $hasManualItems = collect($data['items'])->contains(
                fn ($item): bool => is_array($item)
                    && (! isset($item['product_id']) || $item['product_id'] === null),
            );
            $hasImport = isset($data['import']) && is_array($data['import']);

            // quotation_number is NOT NULL, so the row is first persisted
            // with a unique placeholder and immediately re-keyed to the
            // id-derived number inside the same transaction.
            $request = QuotationRequest::create([
                'quotation_number' => Str::uuid()->toString(),
                'customer_id' => $customer->id,
                'customer_name' => $data['name'],
                'company_name' => $data['company_name'] ?? null,
                'phone' => $data['phone'],
                'email' => $data['email'] ?? null,
                'delivery_address' => $data['delivery_address'],
                'city' => $data['city'],
                'township' => $data['township'] ?? null,
                'landmark' => $data['landmark'] ?? null,
                'required_delivery_date' => $data['required_delivery_date'] ?? null,
                'customer_note' => $data['customer_note'] ?? null,
                'intake_channel' => $hasImport
                    ? IntakeChannel::EXCEL
                    : ($hasManualItems ? IntakeChannel::MANUAL : IntakeChannel::CART),
            ]);

            $request->update(['quotation_number' => $this->quotationNumbers->generate($request)]);

            $catalogItems = array_values(array_filter(
                $data['items'],
                fn (array $item): bool => isset($item['product_id']) && $item['product_id'] !== null,
            ));
            $manualItems = array_values(array_filter(
                $data['items'],
                fn (array $item): bool => ! isset($item['product_id']) || $item['product_id'] === null,
            ));

            if ($catalogItems !== []) {
                $this->itemSnapshots->append($request, $catalogItems);
            }

            if ($manualItems !== []) {
                $this->itemSnapshots->appendManual($request, $manualItems);
            }

            if ($hasImport) {
                $this->imports->create($request, $data['import']);
            }

            return $request->refresh();
        });

        $this->notifications->quotationRequested($request, $customer);

        return $request;
    }

    /**
     * Create a quotation request on a customer's behalf from a list the
     * customer supplied outside the cart (Viber, phone, paper).
     *
     * The identity always comes from the selected customer record, exactly
     * like the customer-submitted flow; the Admin only supplies the contact
     * snapshot and the mixed catalog/manual item list.
     *
     * @param  array<string, mixed>  $data
     */
    public function createForCustomer(
        Customer $customer,
        array $data,
        Admin $admin,
        ?string $ip = null,
    ): QuotationRequest {
        [$request, $summaries] = DB::transaction(function () use ($customer, $data, $admin): array {
            $request = QuotationRequest::create([
                'quotation_number' => Str::uuid()->toString(),
                'customer_id' => $customer->id,
                'customer_name' => $data['name'],
                'company_name' => $data['company_name'] ?? $customer->company_name,
                'phone' => $data['phone'],
                'email' => $data['email'] ?? $customer->email,
                'delivery_address' => $data['delivery_address'],
                'city' => $data['city'],
                'township' => $data['township'] ?? null,
                'landmark' => $data['landmark'] ?? null,
                'required_delivery_date' => $data['required_delivery_date'] ?? null,
                'customer_note' => $data['customer_note'] ?? null,
                'source' => 'admin',
                'intake_channel' => IntakeChannel::ADMIN,
                'created_by_admin_id' => $admin->id,
            ]);

            $request->update(['quotation_number' => $this->quotationNumbers->generate($request)]);

            $summaries = $this->itemSnapshots->appendForAdmin($request, $data['items']);

            return [$request->refresh(), $summaries];
        });

        $this->auditLogs->log(
            $admin,
            'quotation_request.created_for_customer',
            'quotation_request',
            (string) $request->id,
            [],
            [
                'customer_id' => $customer->id,
                'item_count' => count($summaries),
                'items' => $summaries,
            ],
            $ip,
        );

        return $request;
    }
}
