/**
 * Pure helpers for the Admin quotation version builder (Task 07).
 *
 * The form keeps every number as a string while the Admin types. This module
 * converts the state into the API payload (server owns real totals) and
 * provides a transparent local preview of the same formulas.
 */
import type {
  AdminQuotationItem,
  AdminQuotationRequest,
  QuotationVersion,
  QuotationVersionInput,
} from '../api/quotationAdminApi';

export interface VersionLineState {
  key: string;
  /** Null for a free-text manual line. */
  product_id: number | null;
  product_name: string;
  specification: string;
  sku: string | null;
  unit: string;
  supplier_name: string | null;
  photo_url: string | null;
  is_manual: boolean;
  quantity: string;
  unit_price: string;
  discount: string;
  delivery_date: string;
  warranty_note: string;
  supplier_note: string;
}

export interface VersionFormState {
  items: VersionLineState[];
  discount: string;
  delivery_fee: string;
  service_fee_percentage: string;
  payment_terms: string;
  valid_until: string;
  admin_note: string;
}

export interface TotalsPreview {
  lineTotals: number[];
  subtotal: number;
  service_fee: number;
  total_amount: number;
}

export const DEFAULT_COD_TERMS = 'Full payment on delivery (COD).';

export function todayISODate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function addDaysISODate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseWhole(value: string): number {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

export function requestItemToVersionLine(
  item: AdminQuotationItem,
  index: number,
  keyPrefix = 'request',
): VersionLineState {
  return {
    key: `${keyPrefix}-${item.product_id ?? 'manual'}-${index}`,
    product_id: item.product_id,
    product_name: item.product_name_snapshot,
    specification: item.specification_snapshot ?? '',
    sku: item.sku ?? null,
    unit: item.unit ?? '',
    supplier_name: item.supplier?.shop_name ?? null,
    photo_url: item.photo_url ?? null,
    is_manual: item.is_manual || item.product_id === null,
    quantity: String(item.quantity),
    unit_price: item.display_price !== null ? String(item.display_price) : '',
    discount: '0',
    delivery_date: '',
    warranty_note: '',
    supplier_note: '',
  };
}

/** A blank free-text line the Admin can add directly in the version builder. */
export function createManualLine(): VersionLineState {
  return {
    key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    product_id: null,
    product_name: '',
    specification: '',
    sku: null,
    unit: '',
    supplier_name: null,
    photo_url: null,
    is_manual: true,
    quantity: '1',
    unit_price: '',
    discount: '0',
    delivery_date: '',
    warranty_note: '',
    supplier_note: '',
  };
}

function lineIdentity(line: { product_id: number | null; product_name: string }): string {
  return line.product_id !== null ? `p:${line.product_id}` : `m:${line.product_name.trim().toLowerCase()}`;
}

export function createVersionFormState(
  request: AdminQuotationRequest,
  serviceFeeDefault: number,
  validityDays: number,
): VersionFormState {
  return {
    items: request.items.map((item, index) => requestItemToVersionLine(item, index)),
    discount: '0',
    delivery_fee: '0',
    service_fee_percentage: String(serviceFeeDefault),
    payment_terms: DEFAULT_COD_TERMS,
    valid_until: addDaysISODate(validityDays),
    admin_note: '',
  };
}

/**
 * Request lines that are missing from the current draft.
 *
 * Used by "Add request items" so the admin can restore lines the customer
 * added with a change request (or lines that were removed locally) without
 * reloading and losing the rest of the draft.
 */
export function missingRequestItemLines(
  requestItems: AdminQuotationItem[],
  currentLines: VersionLineState[],
): VersionLineState[] {
  const present = new Set(
    currentLines.map((line) => lineIdentity({ product_id: line.product_id, product_name: line.product_name })),
  );
  const keyPrefix = `request-${Date.now()}`;

  return requestItems
    .filter(
      (item) =>
        !present.has(
          lineIdentity({
            product_id: item.product_id,
            product_name: item.product_name_snapshot,
          }),
        ),
    )
    .map((item, index) => requestItemToVersionLine(item, index, keyPrefix));
}

export function editVersionFormState(quotation: QuotationVersion): VersionFormState {
  return {
    items: quotation.items.map((item, index) => ({
      key: `${item.product_id ?? 'free'}-${item.id}-${index}`,
      product_id: item.product_id,
      product_name: item.product_name_snapshot,
      specification: item.specification_snapshot ?? '',
      sku: item.sku_snapshot,
      unit: item.unit_snapshot ?? '',
      supplier_name: item.supplier?.shop_name ?? null,
      photo_url: item.photo_url ?? null,
      is_manual: item.product_id === null,
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
      discount: String(item.discount),
      delivery_date: item.delivery_date ?? '',
      warranty_note: item.warranty_note ?? '',
      supplier_note: item.supplier_note ?? '',
    })),
    discount: String(quotation.discount),
    delivery_fee: String(quotation.delivery_fee),
    service_fee_percentage: String(quotation.service_fee_percentage),
    payment_terms: quotation.payment_terms,
    valid_until: quotation.valid_until,
    admin_note: quotation.admin_note ?? '',
  };
}

export function buildVersionPayload(state: VersionFormState): QuotationVersionInput {
  return {
    items: state.items.map((item) => {
      const line = {
        product_id: item.product_id,
        quantity: parseWhole(item.quantity),
        unit_price: parseWhole(item.unit_price),
        discount: parseWhole(item.discount),
        delivery_date: item.delivery_date.trim() || null,
        warranty_note: item.warranty_note.trim() || null,
        supplier_note: item.supplier_note.trim() || null,
      };

      if (item.product_id !== null) {
        return line;
      }

      return {
        ...line,
        product_name: item.product_name.trim() || null,
        unit: item.unit.trim() || null,
        sku: item.sku,
      };
    }),
    discount: parseWhole(state.discount),
    delivery_fee: parseWhole(state.delivery_fee),
    service_fee_percentage: parseWhole(state.service_fee_percentage),
    payment_terms: state.payment_terms.trim() || DEFAULT_COD_TERMS,
    valid_until: state.valid_until,
    admin_note: state.admin_note.trim() || null,
  };
}

export function previewTotals(state: VersionFormState): TotalsPreview {
  const lineTotals = state.items.map((item) => {
    const gross = parseWhole(item.quantity) * parseWhole(item.unit_price);
    return Math.max(gross - parseWhole(item.discount), 0);
  });

  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0);
  const percentage = parseWhole(state.service_fee_percentage);
  const serviceFee = Math.round((subtotal * percentage) / 100);
  const total =
    subtotal - parseWhole(state.discount) + parseWhole(state.delivery_fee) + serviceFee;

  return {
    lineTotals,
    subtotal,
    service_fee: serviceFee,
    total_amount: total,
  };
}

/**
 * First local problem that should block a save. Server validation remains
 * authoritative, but this catches the common "empty price" case early.
 */
/**
 * Field-keyed local validation messages, matching the server's
 * `items.{index}.{field}` shape. Used to paint the same error border before a
 * round-trip and to focus the first invalid control.
 *
 * @return Record<string, string[]>
 */
export function localVersionErrors(state: VersionFormState): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  if (state.items.length === 0) {
    errors.items = ['Keep at least one item in the quotation.'];
    return errors;
  }

  state.items.forEach((item, index) => {
    const prefix = `items.${index}`;

    if (item.product_id === null && item.product_name.trim() === '') {
      errors[`${prefix}.product_name`] = ['Enter a product name for every manual line.'];
    }

    if (parseWhole(item.quantity) < 1) {
      errors[`${prefix}.quantity`] = [
        `Enter a quantity of at least 1 for ${item.product_name || 'the manual line'}.`,
      ];
    }

    if (item.unit_price.trim() === '') {
      errors[`${prefix}.unit_price`] = [
        `Enter a confirmed unit price for ${item.product_name}.`,
      ];
    } else if (parseWhole(item.unit_price) < 0) {
      errors[`${prefix}.unit_price`] = [
        `The unit price for ${item.product_name} cannot be negative.`,
      ];
    }

    if (parseWhole(item.discount) < 0) {
      errors[`${prefix}.discount`] = [
        `The discount for ${item.product_name} cannot be negative.`,
      ];
    } else if (
      parseWhole(item.discount) >
      parseWhole(item.quantity) * parseWhole(item.unit_price)
    ) {
      errors[`${prefix}.discount`] = [
        `The discount for ${item.product_name} cannot exceed the line value.`,
      ];
    }

    if (item.delivery_date.trim() !== '' && item.delivery_date < todayISODate()) {
      errors[`${prefix}.delivery_date`] = [
        `The delivery date for ${item.product_name} cannot be in the past.`,
      ];
    }
  });

  if (parseWhole(state.discount) > previewTotals(state).subtotal) {
    errors.discount = ['The quotation discount cannot exceed the subtotal.'];
  }

  if (state.service_fee_percentage.trim() === '') {
    errors.service_fee_percentage = [
      'Enter a service fee percentage (use 0 for no service fee).',
    ];
  } else {
    const percentage = parseWhole(state.service_fee_percentage);

    if (percentage < 0 || percentage > 100) {
      errors.service_fee_percentage = [
        'The service fee percentage must be between 0 and 100.',
      ];
    }
  }

  if (state.valid_until.trim() === '') {
    errors.valid_until = ['Choose a validity date.'];
  } else if (state.valid_until < todayISODate()) {
    errors.valid_until = ['The validity date cannot be in the past.'];
  }

  return errors;
}

export function localVersionError(state: VersionFormState): string | null {
  const errors = localVersionErrors(state);
  const first = Object.values(errors)[0];

  return first?.[0] ?? null;
}
