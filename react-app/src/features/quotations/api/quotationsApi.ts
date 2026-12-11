/**
 * Customer quotation request API (Tasks 06 and 08).
 *
 * Wraps the `/customer/quotation-requests` and `/customer/quotations`
 * endpoints documented in the agreed API contract:
 *
 *   GET  /customer/quotation-requests?page&per_page
 *   POST /customer/quotation-requests
 *   GET  /customer/quotation-requests/{id}
 *   POST /customer/quotation-requests/{id}/view
 *   POST /customer/quotations/{quotationId}/accept
 *   POST /customer/quotations/{quotationId}/reject
 *   POST /customer/quotations/{quotationId}/request-change
 *
 * The POST body carries only products already in the buyer's authenticated
 * cart (`product_id`, optional `variant_id`, `quantity`) plus
 * contact/delivery snapshot fields.
 * `customer_id` is resolved server-side from the bearer token — it is never a
 * body field (LogicFlow §5). Prices stay display prices; the server remains
 * the money source of truth (MoneyAndValidationRules §5).
 */
import { apiRequest, type ApiResponse } from '../../../api/client';
import { downloadAuthorizedFile, type DownloadedFile } from '../../../api/download';
import { toQueryString, type PaginationMeta } from '../../../api/query';

export type { PaginationMeta };

/**
 * Quotation request lifecycle status. The contract only fixes `NEW` for
 * Task 06; later tasks extend the vocabulary, so the field stays a plain
 * string and the UI tolerates unknown values.
 */
export type QuotationRequestStatus = string;

export interface QuotationRequestItem {
  /** Null when an Admin compiled the line as a free-text manual item. */
  product_id: number | null;
  supplier_id?: number | null;
  product_name_snapshot: string;
  specification_snapshot: string | null;
  quantity: number;
  display_price: number;
  stock_status: string | null;
  is_manual?: boolean;
  /** Present when the backend eager-loads the product relation. */
  sku?: string | null;
  /** Product unit from the eager-loaded product relation. */
  unit?: string | null;
  /** Product image snapshot; absent when the product relation is not loaded. */
  photo?: string | null;
  photo_url?: string | null;
  supplier?: { id?: number; shop_name?: string | null } | null;
}

export interface QuotationRequest {
  id: number;
  quotation_number: string;
  status: QuotationRequestStatus;
  customer_name: string;
  phone: string;
  city: string;
  township: string | null;
  delivery_address: string;
  items: QuotationRequestItem[];
}

export type QuotationRequestItemInput =
  | { product_id: number; variant_id?: number; quantity: number }
  | {
      product_id?: null;
      product_name: string;
      quantity: number;
      unit?: string;
      sku?: string;
      specification?: string;
    };

export interface QuotationRequestImportRowInput {
  row_number: number;
  product_name: string | null;
  sku?: string | null;
  quantity: number | null;
  unit?: string | null;
}

export interface QuotationRequestImportInput {
  file_name: string;
  file_type: 'xlsx' | 'csv';
  rows: QuotationRequestImportRowInput[];
}

export interface QuotationRequestInput {
  items: QuotationRequestItemInput[];
  /** Reference data from an Excel/CSV upload; null for cart/manual requests. */
  import?: QuotationRequestImportInput;
  name: string;
  phone: string;
  company_name?: string;
  email?: string;
  city: string;
  township?: string;
  delivery_address: string;
  landmark?: string;
  /** ISO date (YYYY-MM-DD); must not be before today. */
  required_delivery_date?: string;
  customer_note?: string;
}

/**
 * Compact snapshot of the request's current quotation version, delivered
 * additively on list rows so a dashboard card can show the total without a
 * second request. Null until the sales team issues the first version.
 */
export interface QuotationRequestSummaryQuotation {
  id: number;
  version: number;
  status: QuotationVersionStatus;
  is_current: boolean;
  total_amount: number;
  valid_until: string | null;
  sent_at: string | null;
  viewed_at?: string | null;
  accepted_at?: string | null;
  rejected_at?: string | null;
  created_at?: string | null;
}

/** One row of the "My quotations" list (Task 06 list foundation). */
export interface QuotationRequestSummary {
  id: number;
  quotation_number: string;
  status: QuotationRequestStatus;
  customer_name: string;
  phone: string;
  city: string;
  township: string | null;
  item_count: number;
  created_at: string;
  current_quotation?: QuotationRequestSummaryQuotation | null;
  current_quotation_id?: number | null;
  current_version?: number | null;
  current_status?: QuotationVersionStatus | null;
  valid_until?: string | null;
  is_expired?: boolean | null;
}

export interface QuotationRequestListParams {
  page?: number;
  per_page?: number;
  /** Request status, e.g. `ACCEPTED`; omitted for all statuses. */
  status?: string;
  /** Inclusive `created_at` calendar bounds (YYYY-MM-DD). */
  from?: string;
  to?: string;
}

export interface QuotationRequestListResult {
  quotation_requests: QuotationRequestSummary[];
  meta: PaginationMeta;
}

/**
 * Additive list fields delivered by Task 08. They are optional so an older
 * backend response still renders (the UI simply omits the current-version
 * markers). `current_status` is the quotation version status.
 */
export interface QuotationRequestSummaryCurrent {
  current_quotation_id?: number | null;
  current_version?: number | null;
  current_status?: QuotationVersionStatus | null;
  valid_until?: string | null;
  is_expired?: boolean | null;
}

export type QuotationVersionStatus =
  | 'DRAFT'
  | 'SENT'
  | 'VIEWED'
  | 'CHANGE_REQUESTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUPERSEDED'
  | 'CANCELLED';

/** One customer-visible action-history entry on a quotation version. */
export interface QuotationVersionAction {
  action: string;
  customer_note?: string | null;
  actor_type?: string | null;
  actor_id?: number | null;
  created_at: string;
}

/**
 * One line of a sent quotation version. The backend resource uses `discount`
 * for the line discount, while older/mock payloads may use `line_discount`;
 * both are accepted. Everything except the snapshot name/quantity/prices is
 * optional so the page renders defensively if a presentation field is omitted.
 */
export interface CustomerQuotationVersionItem {
  id?: number;
  product_id?: number | null;
  product_name_snapshot: string;
  specification_snapshot?: string | null;
  supplier_name_snapshot?: string | null;
  sku_snapshot?: string | null;
  /** Unit frozen on the quotation version line; absent on older payloads. */
  unit_snapshot?: string | null;
  /** Product image snapshot; absent when the product relation is not loaded. */
  photo?: string | null;
  photo_url?: string | null;
  quantity: number;
  unit_price: number;
  line_discount?: number | null;
  /** The backend version resource names this field `discount`. */
  discount?: number | null;
  line_total?: number | null;
  delivery_date?: string | null;
  warranty_note?: string | null;
  supplier_note?: string | null;
  supplier?: { id?: number; shop_name?: string | null } | null;
}

/** A quotation version as shown to the customer (Task 08 contract). */
export interface CustomerQuotationVersion {
  id: number;
  quotation_request_id?: number;
  quotation_number?: string;
  version: number;
  status: QuotationVersionStatus;
  is_current: boolean;
  is_expired?: boolean;
  valid_until: string | null;
  delivery_date: string | null;
  subtotal: number;
  discount_amount: number;
  delivery_fee: number;
  service_fee_percentage: number;
  service_fee: number;
  total_amount: number;
  cod_terms: string | null;
  admin_note: string | null;
  sent_at: string | null;
  /**
   * Whether a generated PDF exists for this version. Admin generates it when
   * the version is sent; `null`/absent means an older backend omitted the
   * field, so the UI keeps the download action available.
   */
  pdf_available?: boolean | null;
  items: CustomerQuotationVersionItem[];
  actions: QuotationVersionAction[];
}

/** Detail payload returned by both GET and POST /view. */
export interface QuotationRequestDetail extends QuotationRequestSummaryCurrent {
  id: number;
  quotation_number: string;
  status: QuotationRequestStatus;
  customer_name: string;
  company_name: string | null;
  phone: string;
  email: string | null;
  city: string;
  township: string | null;
  landmark: string | null;
  delivery_address: string;
  required_delivery_date: string | null;
  customer_note: string | null;
  created_at: string;
  items: QuotationRequestItem[];
  current_quotation_id: number | null;
  /**
   * The order created when the current quotation was accepted. Null until
   * acceptance; the detail page falls back to it so the order survives a
   * reload instead of existing only in the accept response.
   */
  order?: QuotationMutationOrder | null;
  is_expired: boolean;
  can_accept: boolean;
  can_reject: boolean;
  can_request_change: boolean;
  /** Newest first is not guaranteed by the API; the UI sorts defensively. */
  versions: CustomerQuotationVersion[];
}

export interface QuotationRequestDetailResult {
  quotation_request: QuotationRequestDetail;
}

/** 200 payload of the accept/reject/change-request mutations. */
export interface QuotationMutationQuotation {
  id: number;
  version: number;
  status: QuotationVersionStatus;
  total_amount: number;
  valid_until: string | null;
}

export interface QuotationMutationRequest {
  id: number;
  quotation_number: string;
  status: QuotationRequestStatus;
}

/**
 * The order created by the accept transaction (Task 09). The server owns the
 * number, lifecycle statuses, and total; the accept screen only presents it.
 * `order_status`/`payment_status`/`delivery_status` stay plain strings so a
 * later status vocabulary renders without a type change.
 */
export interface QuotationMutationOrder {
  id: number;
  order_number: string;
  order_status: string;
  payment_status: string;
  delivery_status: string;
  total_amount: number;
  created_at: string;
}

export interface QuotationMutationResult {
  quotation: QuotationMutationQuotation;
  request: QuotationMutationRequest;
  /**
   * Present on accept after Task 09; null for reject/change-request and for
   * an accept response from an older backend.
   */
  order?: QuotationMutationOrder | null;
}

/**
 * GET /customer/quotation-requests — the buyer's own requests, newest first.
 * 401 (expired or admin token) surfaces `status` so the caller can send the
 * buyer back to `/login`.
 */
export async function listQuotationRequests(
  params: QuotationRequestListParams = {},
): Promise<ApiResponse<QuotationRequestListResult>> {
  const query = toQueryString({
    page: params.page,
    per_page: params.per_page,
    status: params.status,
    from: params.from,
    to: params.to,
  });

  return apiRequest<QuotationRequestListResult>(`/customer/quotation-requests${query}`);
}

/**
 * POST /customer/quotation-requests — creates the request with immutable
 * contact/delivery/item snapshots and returns the generated quotation number
 * (format `QT-YYYY-####`). A 422 keeps flagging nothing on the server: the
 * callers must keep the buyer's form intact when the response carries
 * `errors` (including per-item keys such as `items.0.quantity`).
 */
export type ImportMatchStatus = 'matched' | 'possible' | 'ambiguous' | 'unmatched';

export interface ImportMatchProduct {
  id: number;
  name: string;
  sku: string | null;
  unit: string | null;
}

export interface ImportMatchResult {
  row_number: number;
  match_status: ImportMatchStatus;
  matched_product_id: number | null;
  matched_product_name: string | null;
  matched_product: ImportMatchProduct | null;
  suggested_products: ImportMatchProduct[];
}

/**
 * POST /customer/quotation-requests/import/matches
 *
 * Advisory catalog suggestions for rows parsed in the browser. The request
 * submission recomputes the matches server-side.
 */
export async function matchQuotationImport(
  rows: Array<{
    row_number: number;
    product_name: string | null;
    sku?: string | null;
  }>,
): Promise<ApiResponse<{ matches: ImportMatchResult[] }>> {
  return apiRequest<{ matches: ImportMatchResult[] }>(
    '/customer/quotation-requests/import/matches',
    {
      method: 'POST',
      body: JSON.stringify({ rows }),
    },
  );
}

export async function createQuotationRequest(
  input: QuotationRequestInput,
): Promise<ApiResponse<{ quotation_request: QuotationRequest }>> {
  return apiRequest<{ quotation_request: QuotationRequest }>(
    '/customer/quotation-requests',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

/**
 * GET /customer/quotation-requests/{id} — the owned request with every visible
 * version. Side-effect free, so it is used for retry and after an action.
 * Cross-customer access returns 404 (the server does not reveal existence).
 */
export async function getQuotationRequest(
  id: number,
): Promise<ApiResponse<QuotationRequestDetailResult>> {
  return apiRequest<QuotationRequestDetailResult>(`/customer/quotation-requests/${id}`);
}

/**
 * POST /customer/quotation-requests/{id}/view — idempotent first-view marker.
 * Returns the same payload as GET, which is why the detail page uses it as its
 * initial load call. Expiry is evaluated lazily by the server here.
 */
export async function markQuotationRequestViewed(
  id: number,
): Promise<ApiResponse<QuotationRequestDetailResult>> {
  return apiRequest<QuotationRequestDetailResult>(
    `/customer/quotation-requests/${id}/view`,
    { method: 'POST' },
  );
}

/**
 * POST /customer/quotations/{quotationId}/accept — the COD acknowledgement is
 * mandatory, and this wrapper always sends `true` so an unchecked checkbox can
 * never reach the server. 409 means the version is no longer current/valid.
 */
export async function acceptQuotation(
  quotationId: number,
): Promise<ApiResponse<QuotationMutationResult>> {
  return apiRequest<QuotationMutationResult>(
    `/customer/quotations/${quotationId}/accept`,
    {
      method: 'POST',
      body: JSON.stringify({ cod_terms_accepted: true }),
    },
  );
}

/**
 * POST /customer/quotations/{quotationId}/reject — the note is optional. An
 * empty/whitespace note is omitted instead of sending a meaningless empty
 * string; a non-empty note is trimmed.
 */
export async function rejectQuotation(
  quotationId: number,
  customerNote?: string,
): Promise<ApiResponse<QuotationMutationResult>> {
  const note = customerNote?.trim() ?? '';

  return apiRequest<QuotationMutationResult>(
    `/customer/quotations/${quotationId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(note !== '' ? { customer_note: note } : {}),
    },
  );
}

/**
 * One catalogue line the customer adds when asking for a revision.
 */
export interface QuotationChangeItemInput {
  product_id: number;
  quantity: number;
}

/**
 * POST /customer/quotations/{quotationId}/request-change — the note or the
 * added items (or both) are required. The UI validates before calling; the
 * server returns 422 when both are empty. A product already on the request has
 * its quantity increased by the server.
 */
export async function requestQuotationChange(
  quotationId: number,
  customerNote: string,
  items: QuotationChangeItemInput[] = [],
): Promise<ApiResponse<QuotationMutationResult>> {
  const note = customerNote.trim();
  const body: { customer_note?: string; items?: QuotationChangeItemInput[] } = {};

  if (note !== '') body.customer_note = note;
  if (items.length > 0) body.items = items;

  return apiRequest<QuotationMutationResult>(
    `/customer/quotations/${quotationId}/request-change`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export type { DownloadedFile };

/**
 * GET /customer/quotations/{quotationId}/pdf/download — the newest PDF the
 * sales team generated for one of the buyer's own versions.
 *
 * A plain <a href> cannot carry the bearer token, so the file is fetched and
 * handed to the browser as a blob. The server answers 404 when no PDF has been
 * generated for the version yet, or when it belongs to another customer.
 */
export async function downloadQuotationPdf(
  quotationId: number,
): Promise<ApiResponse<DownloadedFile>> {
  return downloadAuthorizedFile(
    `/customer/quotations/${quotationId}/pdf/download`,
    `quotation-${quotationId}.pdf`,
  );
}
