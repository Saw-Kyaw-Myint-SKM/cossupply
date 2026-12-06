/**
 * Pure quotation request form helpers (Task 06).
 *
 * Shared by the request form page and its unit tests: the payload is built
 * from the browser cart's snapshot lines plus the request-time contact /
 * delivery fields, so "items derived from the cart" is one deterministic,
 * testable step. Nothing here touches the network or React state.
 */
import type { Translator } from '../../../lib/i18n-context';
import type { CustomerAddress, CustomerAddressInput } from '../../customer/api/addressesApi';
import type {
  QuotationRequestImportInput,
  QuotationRequestInput,
} from '../api/quotationsApi';
import type { CartItem } from '../../../lib/cart-storage';
import { quantityError } from '../../../lib/cart-storage';

export type AddressMode = 'saved' | 'manual';

/** Contact fields prefilled from the customer profile but editable. */
export interface QuotationContactState {
  name: string;
  phone: string;
  company_name: string;
  email: string;
}

/** Manual "use a different address" entry; all fields are strings in state. */
export interface ManualAddressState {
  contact_name: string;
  phone: string;
  city: string;
  township: string;
  ward: string;
  street: string;
  building_no: string;
  landmark: string;
  full_address: string;
}

export function emptyManualAddress(): ManualAddressState {
  return {
    contact_name: '',
    phone: '',
    city: '',
    township: '',
    ward: '',
    street: '',
    building_no: '',
    landmark: '',
    full_address: '',
  };
}

/**
 * A free-text item the customer adds on the quotation request form because it
 * is not in the catalog. Quantity stays a string while typing.
 */
export interface ManualQuotationItemState {
  key: string;
  product_name: string;
  /** Optional customer-supplied SKU; used by Excel import matching. */
  sku?: string;
  /** Original Excel row number, used to attach catalog suggestions. */
  sourceRowNumber?: number;
  quantity: string;
  unit: string;
}

export function emptyManualQuotationItem(): ManualQuotationItemState {
  return {
    key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    product_name: '',
    quantity: '1',
    unit: '',
  };
}

/**
 * Compose a readable full address from the optional part fields. Trimming and
 * filtering keeps stray separators ("#, , Yangon") out of the snapshot.
 */
export function composeFullAddress(
  parts: Pick<
    ManualAddressState,
    'building_no' | 'street' | 'ward' | 'township' | 'city' | 'landmark'
  >,
  t: Translator,
): string {
  const pieces = [parts.building_no, parts.street, parts.ward, parts.township, parts.city]
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '');

  const base = pieces.join(', ');
  const landmark = parts.landmark.trim();
  return landmark !== '' ? `${base ? `${base} — ` : ''}${t('nearLandmark', { landmark })}` : base;
}

/**
 * Resolve the effective delivery address text: the buyer's typed
 * `full_address` when given, otherwise composed from the address parts (the
 * contract allows `full_address` to be composed in the UI).
 */
export function resolveManualFullAddress(manual: ManualAddressState, t: Translator): string {
  const typed = manual.full_address.trim();
  return typed !== '' ? typed : composeFullAddress(manual, t);
}

/**
 * Paste a saved address into the manual form ("prefills from defaults").
 * Every field is copied so switching to manual entry starts from the address
 * the buyer was about to use.
 */
export function prefillManualFromAddress(address: CustomerAddress | null): ManualAddressState {
  if (!address) return emptyManualAddress();

  return {
    contact_name: address.contact_name,
    phone: address.phone,
    city: address.city,
    township: address.township ?? '',
    ward: address.ward ?? '',
    street: address.street ?? '',
    building_no: address.building_no ?? '',
    landmark: address.landmark ?? '',
    full_address: address.full_address,
  };
}

/** Local date in YYYY-MM-DD (the contract's `required_delivery_date` format). */
export function todayISODate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** ISO date check: well-formed and today-or-later (YYYY-MM-DD sorts lexically). */
export function requiredDeliveryDateError(value: string, t: Translator): string | null {
  const date = value.trim();

  if (date === '') return null;
  if (!ISO_DATE_PATTERN.test(date)) return t('validDateError');

  return date >= todayISODate() ? null : t('deliveryDatePast');
}

export interface BuildQuotationPayloadArgs {
  contact: QuotationContactState;
  /** Chosen saved address id, or null. */
  selectedAddressId: number | null;
  mode: AddressMode;
  manual: ManualAddressState;
  /** The saved-address list the picker rendered. */
  addresses: CustomerAddress[];
  items: CartItem[];
  /** Free-text items the customer could not find in the catalog. */
  manualItems?: ManualQuotationItemState[];
  /** Reference rows from an Excel/CSV upload (Excel-only request page). */
  importMeta?: QuotationRequestImportInput | null;
  requiredDeliveryDate: string;
  customerNote: string;
  t: Translator;
  /** "Save to my addresses" checkbox in manual mode. */
  saveToAddressBook: boolean;
}

export interface BuiltQuotationRequest {
  /** true when the request can be sent (and optionally the address saved). */
  ok: boolean;
  /** null while local validation failed; see `fieldErrors` / `itemErrors`. */
  payload: QuotationRequestInput | null;
  fieldErrors: Record<string, string[]>;
  /** Per-line cart problems, keyed like the server as `items.<n>.quantity`. */
  itemErrors: Array<{ key: string; message: string }>;
  /** Input to save to the address book, when the buyer asked for that. */
  addressInput: CustomerAddressInput | null;
  addressErrors: Record<string, string[]>;
}

/**
 * Split server validation errors into form fields and per-item lines
 * (`items.0.product_id`, `items.1.quantity`) so the page can show item
 * problems in the order-summary banner instead of on a missing field.
 */
export function splitServerErrors(errors: Record<string, string[]>): {
  fieldErrors: Record<string, string[]>;
  itemErrors: Array<{ key: string; message: string }>;
} {
  const fieldErrors: Record<string, string[]> = {};
  const itemErrors: Array<{ key: string; message: string }> = [];

  for (const [key, messages] of Object.entries(errors)) {
    if (key.startsWith('items.')) {
      itemErrors.push({ key, message: messages.join(' ') });
    } else {
      fieldErrors[key] = messages;
    }
  }

  return { fieldErrors, itemErrors };
}

/** Nested helper state for building either the request or the address input. */
type DeliveryResolution = {
  name: string;
  phone: string;
  city: string;
  township: string;
  landmark: string;
  deliveryAddress: string;
};

function resolveDelivery(args: BuildQuotationPayloadArgs, fieldErrors: Record<string, string[]>): DeliveryResolution {
  const name = args.contact.name.trim();
  if (name === '') fieldErrors.name = [args.t('nameRequired')];

  const phone = args.contact.phone.trim();
  if (phone === '') fieldErrors.phone = [args.t('phoneRequired')];

  const saved =
    args.mode === 'saved' && args.selectedAddressId !== null
      ? (args.addresses.find((address) => address.id === args.selectedAddressId) ?? null)
      : null;

  if (saved) {
    return {
      name,
      phone,
      city: saved.city,
      township: saved.township ?? '',
      landmark: saved.landmark ?? '',
      deliveryAddress: saved.full_address,
    };
  }

  const manualCity = args.manual.city.trim();
  if (manualCity === '') fieldErrors.city = [args.t('deliveryCityRequired')];

  const deliveryAddress = resolveManualFullAddress(args.manual, args.t);
  if (deliveryAddress === '') {
    fieldErrors.delivery_address = [args.t('deliveryAddressRequired')];
  }

  return {
    name,
    phone,
    city: manualCity,
    township: args.manual.township.trim(),
    landmark: args.manual.landmark.trim(),
    deliveryAddress,
  };
}

/**
 * Build the POST body for `POST /customer/quotation-requests` from the cart
 * snapshot lines and the request-time contact/delivery state.
 *
 * Local pre-checks mirror the server contract (MoneyAndValidationRules §5):
 * required contact fields, a resolvable delivery address, a date not before
 * today, and a whole-number quantity at or above each line's MOQ — the same
 * `quantityError` rule the cart page enforces before navigation.
 *
 * When `saveToAddressBook` is on (manual mode only), the same manual values
 * are prepared as an address book POST; its required fields are validated
 * into `addressErrors`, and `ok` stays false until those pass too — the
 * request must never be submitted with an unsavable address.
 */
export function buildQuotationRequestPayload(args: BuildQuotationPayloadArgs): BuiltQuotationRequest {
  const fieldErrors: Record<string, string[]> = {};
  const itemErrors: Array<{ key: string; message: string }> = [];
  const manualItems = args.manualItems ?? [];

  const delivery = resolveDelivery(args, fieldErrors);

  const dateOption = args.requiredDeliveryDate.trim();
  const dateError = requiredDeliveryDateError(dateOption, args.t);
  if (dateError) fieldErrors.required_delivery_date = [dateError];

  args.items.forEach((item, index) => {
    const error = quantityError(item.quantity, item.minimum_order_quantity);
    if (error) {
      itemErrors.push({ key: `items.${index}.quantity`, message: error });
    }
  });

  manualItems.forEach((item, index) => {
    const lineIndex = args.items.length + index;

    if (item.product_name.trim() === '') {
      itemErrors.push({
        key: `items.${lineIndex}.product_name`,
        message: args.t('manualItemNameRequired'),
      });
    }

    if (Math.trunc(Number(item.quantity)) < 1) {
      itemErrors.push({
        key: `items.${lineIndex}.quantity`,
        message: args.t('manualItemQuantityInvalid'),
      });
    }
  });

  if (args.items.length === 0 && manualItems.length === 0) {
    itemErrors.push({ key: 'items', message: args.t('manualItemRequired') });
  }

  const companyName = args.contact.company_name.trim();
  const email = args.contact.email.trim();

  const payload =
    Object.keys(fieldErrors).length === 0 && itemErrors.length === 0
      ? {
          items: [
            ...args.items.map((item) => ({
              product_id: item.product_id,
              ...(item.variant_id !== null ? { variant_id: item.variant_id } : {}),
              quantity: item.quantity,
            })),
            ...manualItems.map((item) => ({
              product_name: item.product_name.trim(),
              quantity: Math.max(1, Math.trunc(Number(item.quantity))),
              ...(item.unit.trim() !== '' ? { unit: item.unit.trim() } : {}),
              ...(item.sku?.trim() ? { sku: item.sku.trim() } : {}),
            })),
          ],
          ...(args.importMeta ? { import: args.importMeta } : {}),
          name: delivery.name,
          phone: delivery.phone,
          ...(companyName !== '' ? { company_name: companyName } : {}),
          ...(email !== '' ? { email } : {}),
          city: delivery.city,
          ...(delivery.township !== '' ? { township: delivery.township } : {}),
          delivery_address: delivery.deliveryAddress,
          ...(delivery.landmark !== '' ? { landmark: delivery.landmark } : {}),
          ...(dateOption !== '' ? { required_delivery_date: dateOption } : {}),
          ...(args.customerNote.trim() !== '' ? { customer_note: args.customerNote.trim() } : {}),
        }
      : null;

  let addressInput: CustomerAddressInput | null = null;
  const addressErrors: Record<string, string[]> = {};

  if (args.mode === 'manual' && args.saveToAddressBook) {
    const contactName = args.manual.contact_name.trim();
    const addressPhone = args.manual.phone.trim();
    const township = args.manual.township.trim();
    const fullAddress = resolveManualFullAddress(args.manual, args.t);

    if (contactName === '') addressErrors.contact_name = [args.t('contactPersonRequired')];
    if (addressPhone === '') addressErrors.phone = [args.t('addressPhoneRequired')];
    if (township === '') addressErrors.township = [args.t('townshipRequired')];
    if (fullAddress === '') {
      addressErrors.full_address = [args.t('fullAddressRequired')];
    }

    if (Object.keys(addressErrors).length === 0) {
      const ward = args.manual.ward.trim();
      const street = args.manual.street.trim();
      const buildingNo = args.manual.building_no.trim();
      const landmark = args.manual.landmark.trim();

      addressInput = {
        contact_name: contactName,
        phone: addressPhone,
        city: args.manual.city.trim(),
        township,
        ...(ward !== '' ? { ward } : {}),
        ...(street !== '' ? { street } : {}),
        ...(buildingNo !== '' ? { building_no: buildingNo } : {}),
        ...(landmark !== '' ? { landmark } : {}),
        full_address: fullAddress,
      };
    }
  }

  const ok = payload !== null && (!args.saveToAddressBook || addressInput !== null);

  return { ok, payload, fieldErrors, itemErrors, addressInput, addressErrors };
}
