/**
 * Admin quotation workflow API (Task 07).
 *
 * Wraps the `/admin/quotation-requests/*` and `/admin/quotations/*`
 * endpoints documented in `laravel-api/api_doc.md`. Money values are always
 * integer MMK and every total is calculated by the server; the UI only shows
 * a local preview before saving.
 */
import { apiRequest, type ApiResponse } from '../../../api/client';
import { downloadAuthorizedFile, type DownloadedFile } from '../../../api/download';
import { toQueryString, type PaginationMeta } from '../../../api/query';

export type QuotationRequestStatus =
  | 'NEW'
  | 'CONTACTING_SUPPLIER'
  | 'SUPPLIER_RESPONSE_PENDING'
  | 'PREPARING_QUOTATION'
  | 'QUOTATION_SENT'
  | 'CUSTOMER_REVIEWING'
  | 'CHANGE_REQUESTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export const QUOTATION_REQUEST_STATUSES: QuotationRequestStatus[] = [
  'NEW',
  'CONTACTING_SUPPLIER',
  'SUPPLIER_RESPONSE_PENDING',
  'PREPARING_QUOTATION',
  'QUOTATION_SENT',
  'CUSTOMER_REVIEWING',
  'CHANGE_REQUESTED',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
];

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

export type SupplierContactMethod = 'VIBER' | 'PHONE' | 'EMAIL' | 'TELEGRAM' | 'OTHER';

export type QuotationIntakeChannel = 'cart' | 'manual' | 'excel' | 'admin';

export interface QuotationRequestImportRow {
  id: number;
  row_number: number;
  product_name: string | null;
  sku: string | null;
  quantity: number | null;
  unit: string | null;
  status: 'accepted' | 'skipped';
  match_status: 'matched' | 'possible' | 'ambiguous' | 'unmatched';
  matched_product_id: number | null;
  matched_product_name: string | null;
  suggested_products: Array<{
    id: number;
    name: string;
    sku: string | null;
    unit: string | null;
  }>;
  error_message: string | null;
}

export interface QuotationRequestImport {
  id: number;
  quotation_request_id: number;
  file_name: string;
  file_type: 'xlsx' | 'csv';
  parsed_row_count: number;
  accepted_row_count: number;
  skipped_row_count: number;
  created_at: string | null;
  rows?: QuotationRequestImportRow[];
}

export interface AdminOption {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface AdminSupplierSummary {
  id: number;
  shop_name: string | null;
  contact_person?: string | null;
  phone?: string | null;
  viber_phone?: string | null;
  email?: string | null;
  delivery_time?: string | null;
  warranty_policy?: string | null;
}

export interface AdminQuotationItem {
  id: number;
  product_id: number | null;
  supplier_id: number | null;
  product_name_snapshot: string;
  specification_snapshot: string | null;
  quantity: number;
  display_price: number | null;
  stock_status: string | null;
  /** True for a free-text line that is not linked to the catalog. */
  is_manual: boolean;
  sku?: string | null;
  /** Product unit (or the stored manual unit). */
  unit?: string | null;
  /** Product image snapshot; absent when the product relation is not loaded. */
  photo?: string | null;
  photo_url?: string | null;
  supplier?: AdminSupplierSummary | null;
}

export interface SupplierCommunication {
  id: number;
  supplier_id: number;
  contact_method: SupplierContactMethod;
  message_text: string | null;
  supplier_response: string | null;
  attachment_path: string | null;
  attachment_url: string | null;
  contacted_at: string | null;
  responded_at: string | null;
  created_at: string | null;
  admin?: { id: number; name: string } | null;
}

export interface SupplierGroup {
  supplier: AdminSupplierSummary;
  items: AdminQuotationItem[];
  communications: SupplierCommunication[];
}

export interface AdminQuotationRequestSummary {
  id: number;
  quotation_number: string;
  customer_id: number;
  customer_name: string;
  company_name: string | null;
  phone: string;
  email: string | null;
  city: string;
  township: string | null;
  status: QuotationRequestStatus;
  /** `admin` when the request was compiled by staff on the customer's behalf. */
  source: 'customer' | 'admin';
  /** How the request entered the system. */
  intake_channel: QuotationIntakeChannel | null;
  /** Retained after import row data is deleted. */
  source_file_name: string | null;
  import_row_count: number | null;
  unmatched_item_count: number;
  has_import_data: boolean;
  import_data_deleted: boolean;
  can_delete_import: boolean;
  import?: QuotationRequestImport | null;
  /** True when the original item snapshots may still be edited. */
  can_edit_items: boolean;
  created_by_admin: { id: number; name: string } | null;
  item_count?: number;
  assigned_admin: { id: number; name: string } | null;
  required_delivery_date: string | null;
  created_at: string;
}

export interface AdminQuotationRequest extends AdminQuotationRequestSummary {
  delivery_address: string;
  landmark: string | null;
  customer_note: string | null;
  updated_at: string;
  items: AdminQuotationItem[];
  suppliers: SupplierGroup[];
  communications: SupplierCommunication[];
  quotations: QuotationVersion[];
  current_quotation: QuotationVersion | null;
}

export interface QuotationVersionItem {
  id: number;
  product_id: number | null;
  supplier_id: number | null;
  product_name_snapshot: string;
  sku_snapshot: string | null;
  unit_snapshot?: string | null;
  specification_snapshot: string | null;
  quantity: number;
  unit_price: number;
  discount: number;
  line_total: number;
  delivery_date: string | null;
  warranty_note: string | null;
  supplier_note: string | null;
  /** Product image snapshot; absent when the product relation is not loaded. */
  photo?: string | null;
  photo_url?: string | null;
  supplier?: { id: number; shop_name: string } | null;
}

export interface QuotationPdf {
  id: number;
  file_name: string;
  generated_at: string;
  download_url: string;
  generated_by_admin?: { id: number; name: string } | null;
}

export interface EmailLog {
  id: number;
  recipient_email: string;
  email_type: string;
  subject: string;
  status: 'SENT' | 'FAILED';
  sent_at: string | null;
  error_message: string | null;
  created_at: string;
}

export interface QuotationVersion {
  id: number;
  quotation_request_id: number;
  quotation_number: string;
  version: number;
  status: QuotationVersionStatus;
  is_current: boolean;
  subtotal: number;
  discount: number;
  delivery_fee: number;
  service_fee_percentage: number;
  service_fee: number;
  total_amount: number;
  payment_method: string;
  payment_terms: string;
  valid_until: string;
  admin_note: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  rejected_at: string | null;
  created_at: string;
  created_by_admin?: { id: number; name: string } | null;
  items: QuotationVersionItem[];
  pdfs: QuotationPdf[];
  email_logs: EmailLog[];
}

export interface QuotationRequestListParams {
  page?: number;
  per_page?: number;
  status?: QuotationRequestStatus | '';
  intake?: QuotationIntakeChannel | '';
  needs_review?: boolean;
  assigned_admin_id?: number | '';
  unassigned?: boolean;
  search?: string;
}

export interface QuotationRequestListResult {
  quotation_requests: AdminQuotationRequestSummary[];
  meta: PaginationMeta;
  statuses: QuotationRequestStatus[];
  service_fee_default_percentage: number;
}

export interface QuotationRequestDetailResult {
  quotation_request: AdminQuotationRequest;
  service_fee_default_percentage: number;
  quotation_validity_days: number;
  default_delivery_fee: number;
  admins: AdminOption[];
}

export async function listAdminQuotationRequests(
  params: QuotationRequestListParams = {},
): Promise<ApiResponse<QuotationRequestListResult>> {
  const query = toQueryString({
    page: params.page,
    per_page: params.per_page,
    status: params.status,
    intake: params.intake,
    needs_review: params.needs_review ? 1 : undefined,
    assigned_admin_id: params.assigned_admin_id,
    unassigned: params.unassigned ? 1 : undefined,
    search: params.search,
  });

  return apiRequest<QuotationRequestListResult>(`/admin/quotation-requests${query}`);
}

export interface AdminQuotationRequestItemInput {
  kind?: 'catalog' | 'manual';
  /** Catalog product, or null for a manual/free-text line. */
  product_id?: number | null;
  product_name?: string | null;
  quantity: number;
  unit?: string | null;
  sku?: string | null;
  specification?: string | null;
  supplier_id?: number | null;
  /** Indicative catalog price for the request snapshot. */
  display_price?: number | null;
}

export interface AdminQuotationRequestInput {
  customer_id: number;
  name: string;
  phone: string;
  company_name?: string | null;
  email?: string | null;
  city: string;
  township?: string | null;
  delivery_address: string;
  landmark?: string | null;
  required_delivery_date?: string | null;
  customer_note?: string | null;
  items: AdminQuotationRequestItemInput[];
}

/**
 * POST /admin/quotation-requests
 *
 * Compile a quotation request for a registered customer from a list they
 * supplied outside the cart. The server snapshots every line.
 */
export async function createAdminQuotationRequest(
  input: AdminQuotationRequestInput,
): Promise<ApiResponse<{ quotation_request: AdminQuotationRequest }>> {
  return apiRequest('/admin/quotation-requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function addQuotationRequestItem(
  requestId: number,
  input: AdminQuotationRequestItemInput,
): Promise<ApiResponse<{ item: AdminQuotationItem }>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/items`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateQuotationRequestItem(
  requestId: number,
  itemId: number,
  input: Partial<AdminQuotationRequestItemInput>,
): Promise<ApiResponse<{ item: AdminQuotationItem }>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteQuotationRequestItem(
  requestId: number,
  itemId: number,
): Promise<ApiResponse<null>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/items/${itemId}`, {
    method: 'DELETE',
  });
}

/**
 * PATCH /admin/quotation-requests/{request}/items/{item}/supplier
 *
 * Routing metadata for a manual line; the customer's snapshot is untouched.
 */
export async function updateQuotationRequestItemSupplier(
  requestId: number,
  itemId: number,
  supplierId: number | null,
): Promise<ApiResponse<{ item: AdminQuotationItem }>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/items/${itemId}/supplier`, {
    method: 'PATCH',
    body: JSON.stringify({ supplier_id: supplierId }),
  });
}

export async function getAdminQuotationRequest(
  id: number,
): Promise<ApiResponse<QuotationRequestDetailResult>> {
  return apiRequest<QuotationRequestDetailResult>(`/admin/quotation-requests/${id}`);
}

export interface QuotationRequestImportResult {
  import: QuotationRequestImport | null;
  import_data_deleted: boolean;
  file_name: string | null;
  import_row_count: number | null;
}

export async function getQuotationRequestImport(
  requestId: number,
): Promise<ApiResponse<QuotationRequestImportResult>> {
  return apiRequest<QuotationRequestImportResult>(
    `/admin/quotation-requests/${requestId}/import`,
  );
}

export async function deleteQuotationRequestImport(
  requestId: number,
): Promise<ApiResponse<null>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/import`, {
    method: 'DELETE',
  });
}

export async function assignQuotationRequest(
  id: number,
  assignedAdminId: number | null,
): Promise<ApiResponse<{ quotation_request: AdminQuotationRequestSummary }>> {
  return apiRequest(`/admin/quotation-requests/${id}/assignment`, {
    method: 'PATCH',
    body: JSON.stringify({ assigned_admin_id: assignedAdminId }),
  });
}

export async function updateQuotationRequestStatus(
  id: number,
  status: QuotationRequestStatus,
): Promise<ApiResponse<{ quotation_request: AdminQuotationRequestSummary }>> {
  return apiRequest(`/admin/quotation-requests/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export interface SupplierCommunicationInput {
  supplier_id: number;
  contact_method: SupplierContactMethod;
  message_text: string;
  supplier_response: string;
  responded_at?: string;
  attachment: File | null;
}

export async function createSupplierCommunication(
  requestId: number,
  input: SupplierCommunicationInput,
): Promise<
  ApiResponse<{
    communication: SupplierCommunication;
    request_status: QuotationRequestStatus;
  }>
> {
  const form = new FormData();
  form.append('supplier_id', String(input.supplier_id));
  form.append('contact_method', input.contact_method);
  form.append('message_text', input.message_text.trim());
  form.append('supplier_response', input.supplier_response.trim());

  if (input.responded_at) form.append('responded_at', input.responded_at);
  if (input.attachment) form.append('attachment', input.attachment);

  return apiRequest(`/admin/quotation-requests/${requestId}/communications`, {
    method: 'POST',
    body: form,
  });
}

export interface BulkSupplierCommunicationInput {
  /** Selected suppliers; omit or leave empty to log every supplier in the request. */
  supplier_ids?: number[];
  contact_method: SupplierContactMethod;
  message_text: string;
  attachment: File | null;
}

/**
 * POST /admin/quotation-requests/{id}/communications/bulk
 *
 * Appends the same contact entry to every selected supplier group. The server
 * stores the attachment once and shares its path across the created rows.
 */
export async function createBulkSupplierCommunication(
  requestId: number,
  input: BulkSupplierCommunicationInput,
): Promise<
  ApiResponse<{
    communications: SupplierCommunication[];
    request_status: QuotationRequestStatus;
  }>
> {
  const form = new FormData();
  form.append('contact_method', input.contact_method);
  form.append('message_text', input.message_text.trim());

  for (const supplierId of input.supplier_ids ?? []) {
    form.append('supplier_ids[]', String(supplierId));
  }

  if (input.attachment) form.append('attachment', input.attachment);

  return apiRequest(`/admin/quotation-requests/${requestId}/communications/bulk`, {
    method: 'POST',
    body: form,
  });
}

export interface QuotationVersionItemInput {
  /** Null for a free-text manual line. */
  product_id: number | null;
  product_name?: string | null;
  unit?: string | null;
  sku?: string | null;
  supplier_id?: number | null;
  quantity: number;
  unit_price: number;
  discount: number;
  delivery_date?: string | null;
  warranty_note?: string | null;
  supplier_note?: string | null;
}

export interface QuotationVersionInput {
  items: QuotationVersionItemInput[];
  discount: number;
  delivery_fee: number;
  service_fee_percentage: number;
  payment_terms: string;
  valid_until: string;
  admin_note?: string | null;
}

export async function createQuotationVersion(
  requestId: number,
  input: QuotationVersionInput,
): Promise<ApiResponse<{ quotation: QuotationVersion }>> {
  return apiRequest(`/admin/quotation-requests/${requestId}/quotations`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getQuotationVersion(
  id: number,
): Promise<ApiResponse<{ quotation: QuotationVersion }>> {
  return apiRequest(`/admin/quotations/${id}`);
}

export async function updateQuotationVersion(
  id: number,
  input: QuotationVersionInput,
): Promise<ApiResponse<{ quotation: QuotationVersion }>> {
  return apiRequest(`/admin/quotations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function sendQuotation(
  id: number,
): Promise<ApiResponse<{ quotation: QuotationVersion; email: EmailLog }>> {
  return apiRequest(`/admin/quotations/${id}/send`, { method: 'POST' });
}

export async function resendQuotationEmail(
  id: number,
): Promise<ApiResponse<{ email: EmailLog }>> {
  return apiRequest(`/admin/quotations/${id}/resend`, { method: 'POST' });
}

export async function generateQuotationPdf(
  id: number,
): Promise<ApiResponse<{ pdf: QuotationPdf }>> {
  return apiRequest(`/admin/quotations/${id}/pdf`, { method: 'POST' });
}

export type { DownloadedFile };

export async function downloadQuotationPdf(id: number): Promise<ApiResponse<DownloadedFile>> {
  return downloadAuthorizedFile(`/admin/quotations/${id}/pdf/download`, `quotation-${id}.pdf`);
}

export async function downloadAdminPrivateFile(
  path: string,
  fallbackName: string,
): Promise<ApiResponse<DownloadedFile>> {
  return downloadAuthorizedFile(`/admin/files/${path}`, fallbackName);
}
