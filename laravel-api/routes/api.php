<?php

use App\Http\Controllers\Api\V1\AdminAuditLogController;
use App\Http\Controllers\Api\V1\AdminAuthController;
use App\Http\Controllers\Api\V1\AdminBannerController;
use App\Http\Controllers\Api\V1\AdminCategoryController;
use App\Http\Controllers\Api\V1\AdminCustomerController;
use App\Http\Controllers\Api\V1\AdminDashboardController;
use App\Http\Controllers\Api\V1\AdminEmailLogController;
use App\Http\Controllers\Api\V1\AdminManagementController;
use App\Http\Controllers\Api\V1\AdminOrderController;
use App\Http\Controllers\Api\V1\AdminPrivateFileController;
use App\Http\Controllers\Api\V1\AdminProductController;
use App\Http\Controllers\Api\V1\AdminQuotationController;
use App\Http\Controllers\Api\V1\AdminQuotationRequestController;
use App\Http\Controllers\Api\V1\AdminSettingController;
use App\Http\Controllers\Api\V1\AdminSupplierController;
use App\Http\Controllers\Api\V1\AdminSupportController;
use App\Http\Controllers\Api\V1\CustomerAddressController;
use App\Http\Controllers\Api\V1\CustomerAuthController;
use App\Http\Controllers\Api\V1\CustomerOrderController;
use App\Http\Controllers\Api\V1\CustomerProfileController;
use App\Http\Controllers\Api\V1\CustomerQuotationController;
use App\Http\Controllers\Api\V1\CustomerQuotationRequestController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\PublicBannerController;
use App\Http\Controllers\Api\V1\PublicCategoryController;
use App\Http\Controllers\Api\V1\PublicProductController;
use App\Http\Controllers\Api\V1\PublicSettingController;
use App\Http\Controllers\Api\V1\PublicSupplierController;
use App\Http\Controllers\Api\V1\SupportController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

/*
|--------------------------------------------------------------------------
| Health Check (Public)
|--------------------------------------------------------------------------
*/
Route::get('/health', [HealthController::class, 'check']);

/*
|--------------------------------------------------------------------------
| Public Catalog Routes (Guest browsing, no authentication)
|--------------------------------------------------------------------------
*/
Route::get('/products', [PublicProductController::class, 'index']);
Route::get('/products/{productId}', [PublicProductController::class, 'show']);
Route::get('/categories', [PublicCategoryController::class, 'index']);
Route::get('/suppliers', [PublicSupplierController::class, 'index']);

// Home-page hero banners (ACTIVE only, admin-defined order)
Route::get('/banners', [PublicBannerController::class, 'index']);

/*
|--------------------------------------------------------------------------
| Public Settings (Guest read-only subset)
|--------------------------------------------------------------------------
*/
Route::get('/settings/public', [PublicSettingController::class, 'index']);

/*
|--------------------------------------------------------------------------
| Public AI Support Chat
|--------------------------------------------------------------------------
|
| Guests and signed-in customers share the same endpoints. The visitor token
| is opaque and bound to one identity; an optional Sanctum bearer token links
| the conversation to a customer without ever trusting a client customer id.
|
*/
Route::prefix('support')->group(function () {
    Route::get('/config', [SupportController::class, 'config']);
    Route::post('/session', [SupportController::class, 'session'])
        ->middleware('throttle:support-session');
    Route::post('/messages', [SupportController::class, 'messages'])
        ->middleware('throttle:ai-support');
    Route::get('/messages', [SupportController::class, 'history'])
        ->middleware('throttle:support-read');
    Route::post('/conversations/new', [SupportController::class, 'newConversation'])
        ->middleware('throttle:support-read');
});

/*
|--------------------------------------------------------------------------
| Customer Authentication Routes (Public)
|--------------------------------------------------------------------------
*/
Route::post('/auth/register', [CustomerAuthController::class, 'register'])
    ->middleware('throttle:register');
Route::post('/auth/login', [CustomerAuthController::class, 'login'])
    ->middleware('throttle:customer-login');

/*
|--------------------------------------------------------------------------
| Protected Customer Routes
|--------------------------------------------------------------------------
*/
Route::middleware(['auth:sanctum', 'active_account', 'customer'])->group(function () {
    Route::post('/auth/logout', [CustomerAuthController::class, 'logout']);
    Route::get('/auth/user', [CustomerAuthController::class, 'user']);

    // Customer profile (self-service; email/phone managed server-side)
    Route::get('/customer/profile', [CustomerProfileController::class, 'show']);
    Route::put('/customer/profile', [CustomerProfileController::class, 'update']);
    Route::put('/customer/profile/password', [CustomerProfileController::class, 'updatePassword']);

    // Customer address book
    Route::get('/customer/addresses', [CustomerAddressController::class, 'index']);
    Route::post('/customer/addresses', [CustomerAddressController::class, 'store']);
    Route::get('/customer/addresses/{address}', [CustomerAddressController::class, 'show']);
    Route::put('/customer/addresses/{address}', [CustomerAddressController::class, 'update']);
    Route::delete('/customer/addresses/{address}', [CustomerAddressController::class, 'destroy']);

    // Quotation requests (submitted from the cart, customer-owned reads)
    Route::get('/customer/quotation-requests', [CustomerQuotationRequestController::class, 'index']);
    Route::post('/customer/quotation-requests', [CustomerQuotationRequestController::class, 'store']);
    Route::post('/customer/quotation-requests/import/matches', [CustomerQuotationRequestController::class, 'matchImport']);
    Route::get('/customer/quotation-requests/{quotationRequest}', [CustomerQuotationController::class, 'show']);
    // Idempotent first-view marker; same payload as the GET above.
    Route::post('/customer/quotation-requests/{quotationRequest}/view', [CustomerQuotationController::class, 'show']);

    // Latest generated PDF for an owned version (generated by Admin on send)
    Route::get('/customer/quotations/{quotation}/pdf/download', [CustomerQuotationController::class, 'downloadPdf']);

    // Customer quotation review and decisions (current valid version only)
    Route::post('/customer/quotations/{quotation}/accept', [CustomerQuotationController::class, 'accept']);
    Route::post('/customer/quotations/{quotation}/reject', [CustomerQuotationController::class, 'reject']);
    Route::post('/customer/quotations/{quotation}/request-change', [CustomerQuotationController::class, 'requestChange']);

    // Customer orders (created only from an accepted quotation)
    Route::get('/customer/orders', [CustomerOrderController::class, 'index']);
    Route::get('/customer/orders/{order}', [CustomerOrderController::class, 'show']);
    Route::get('/customer/orders/{order}/receipt/download', [CustomerOrderController::class, 'downloadReceipt']);
    Route::get('/customer/orders/{order}/invoice/download', [CustomerOrderController::class, 'downloadInvoice']);
});

/*
|--------------------------------------------------------------------------
| Shared Authenticated Notification Routes (Customer and Admin)
|--------------------------------------------------------------------------
|
| The recipient is resolved from the bearer token inside the controller, so
| both account types use the same documented /notifications endpoints.
|
*/
Route::middleware(['auth:sanctum', 'active_account', 'throttle:notifications'])->group(function () {
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
    Route::delete('/notifications', [NotificationController::class, 'destroyMany']);
    Route::delete('/notifications/{notification}', [NotificationController::class, 'destroy']);
});

/*
|--------------------------------------------------------------------------
| Admin Authentication Routes (Public)
|--------------------------------------------------------------------------
*/
Route::post('/admin/login', [AdminAuthController::class, 'login'])
    ->middleware('throttle:admin-login');

/*
|--------------------------------------------------------------------------
| Protected Admin Routes
|--------------------------------------------------------------------------
*/
Route::middleware(['auth:sanctum', 'active_account', 'admin'])->group(function () {
    Route::post('/admin/logout', [AdminAuthController::class, 'logout']);
    Route::get('/admin/user', [AdminAuthController::class, 'user']);

    // Dashboard activity totals, today's sidebar counters and hourly/daily series
    Route::get('/admin/dashboard/counters', [AdminDashboardController::class, 'counters']);
    Route::get('/admin/dashboard/stats', [AdminDashboardController::class, 'stats']);

    // Master settings
    Route::get('/admin/settings', [AdminSettingController::class, 'index']);
    Route::put('/admin/settings/{setting}', [AdminSettingController::class, 'update']);
    Route::patch('/admin/settings', [AdminSettingController::class, 'bulkUpdate']);

    // Admin account management (super admin only; `admin` ability alone is not enough)
    Route::middleware('super_admin')->group(function () {
        Route::apiResource('/admin/admin-users', AdminManagementController::class);
        Route::patch('/admin/admin-users/{adminUser}/password', [AdminManagementController::class, 'updatePassword']);
    });

    // Catalog: categories, suppliers and products
    Route::apiResource('/admin/banners', AdminBannerController::class);
    Route::apiResource('/admin/categories', AdminCategoryController::class);
    Route::apiResource('/admin/suppliers', AdminSupplierController::class)->except('destroy');
    Route::apiResource('/admin/products', AdminProductController::class);
    Route::patch('/admin/products/{product}/status', [AdminProductController::class, 'updateStatus']);
    Route::post('/admin/products/generate-sku', [AdminProductController::class, 'generateSku']);

    // Quotation request queue, assignment, supplier logs and version drafts
    Route::get('/admin/admins', [AdminQuotationRequestController::class, 'admins']);
    Route::get('/admin/quotation-requests', [AdminQuotationRequestController::class, 'index']);
    Route::post('/admin/quotation-requests', [AdminQuotationRequestController::class, 'store']);
    Route::get('/admin/quotation-requests/{quotationRequest}', [AdminQuotationRequestController::class, 'show']);
    Route::get('/admin/quotation-requests/{quotationRequest}/import', [AdminQuotationRequestController::class, 'showImport']);
    Route::delete('/admin/quotation-requests/{quotationRequest}/import', [AdminQuotationRequestController::class, 'destroyImport'])
        ->middleware('super_admin');
    Route::post('/admin/quotation-requests/{quotationRequest}/items', [AdminQuotationRequestController::class, 'storeItem']);
    Route::patch('/admin/quotation-requests/{quotationRequest}/items/{item}', [AdminQuotationRequestController::class, 'updateItem']);
    Route::patch('/admin/quotation-requests/{quotationRequest}/items/{item}/supplier', [AdminQuotationRequestController::class, 'updateItemSupplier']);
    Route::delete('/admin/quotation-requests/{quotationRequest}/items/{item}', [AdminQuotationRequestController::class, 'destroyItem']);
    Route::patch('/admin/quotation-requests/{quotationRequest}/assignment', [AdminQuotationRequestController::class, 'assign']);
    Route::patch('/admin/quotation-requests/{quotationRequest}/status', [AdminQuotationRequestController::class, 'updateStatus']);
    Route::post('/admin/quotation-requests/{quotationRequest}/communications', [AdminQuotationRequestController::class, 'storeCommunication']);
    Route::post('/admin/quotation-requests/{quotationRequest}/communications/bulk', [AdminQuotationRequestController::class, 'storeBulkCommunication']);
    Route::post('/admin/quotation-requests/{quotationRequest}/quotations', [AdminQuotationRequestController::class, 'storeVersion']);

    // Quotation version draft lifecycle, PDF and email resend
    Route::get('/admin/quotations/{quotation}', [AdminQuotationController::class, 'show']);
    Route::put('/admin/quotations/{quotation}', [AdminQuotationController::class, 'update']);
    Route::post('/admin/quotations/{quotation}/send', [AdminQuotationController::class, 'send']);
    Route::post('/admin/quotations/{quotation}/resend', [AdminQuotationController::class, 'resend']);
    Route::post('/admin/quotations/{quotation}/pdf', [AdminQuotationController::class, 'generatePdf']);
    Route::get('/admin/quotations/{quotation}/pdf/download', [AdminQuotationController::class, 'downloadPdf']);

    // Order queue and supplier-confirmation workflow
    Route::get('/admin/orders', [AdminOrderController::class, 'index']);
    Route::get('/admin/orders/{order}', [AdminOrderController::class, 'show']);
    Route::post('/admin/orders/{order}/supplier-confirmation', [AdminOrderController::class, 'supplierConfirmation']);
    Route::post('/admin/orders/{order}/cancel', [AdminOrderController::class, 'cancel']);

    // Delivery workflow, full COD collection, verification and receipts
    Route::post('/admin/orders/{order}/delivery-status', [AdminOrderController::class, 'deliveryStatus']);
    Route::post('/admin/orders/{order}/cash-collection', [AdminOrderController::class, 'cashCollection']);
    Route::post('/admin/orders/{order}/payment-confirmation', [AdminOrderController::class, 'paymentConfirmation']);
    Route::post('/admin/orders/{order}/customer-refused-payment', [AdminOrderController::class, 'customerRefusedPayment']);
    Route::get('/admin/orders/{order}/receipt/download', [AdminOrderController::class, 'downloadReceipt']);
    Route::post('/admin/orders/{order}/invoice', [AdminOrderController::class, 'generateInvoice']);
    Route::get('/admin/orders/{order}/invoice/download', [AdminOrderController::class, 'downloadInvoice']);

    // Email delivery log and resend actions
    Route::get('/admin/email-logs', [AdminEmailLogController::class, 'index']);
    Route::post('/admin/email-logs/{emailLog}/resend', [AdminEmailLogController::class, 'resend']);

    // AI support conversations: read-only list/detail, usage and audited delete
    Route::get('/admin/support/conversations', [AdminSupportController::class, 'index']);
    Route::get('/admin/support/conversations/{conversation}', [AdminSupportController::class, 'show']);
    Route::delete('/admin/support/conversations/{conversation}', [AdminSupportController::class, 'destroy']);
    Route::get('/admin/support/usage', [AdminSupportController::class, 'usage']);
    Route::post('/admin/support/ai/test', [AdminSupportController::class, 'testAiConnection']);

    // Read-only customer directory and append-only audit trail
    Route::get('/admin/customers', [AdminCustomerController::class, 'index']);
    Route::get('/admin/customers/{customer}', [AdminCustomerController::class, 'show']);
    Route::get('/admin/audit-logs', [AdminAuditLogController::class, 'index']);

    // Private file streaming (receipts, cash payment proofs, signatures, attachments)
    Route::get('/admin/files/{path}', [AdminPrivateFileController::class, 'show'])
        ->where('path', '.*');
});
