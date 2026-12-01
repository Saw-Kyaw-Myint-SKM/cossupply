# Task 15 — Admin-created Quotation Request

## Goal

Let an Admin compile a quotation request on a registered customer's behalf
from a product list the customer supplied outside the cart (Viber, phone,
paper), then continue through the existing version → send → accept → order
flow.

## Dependencies

- Task 06
- Task 07
- Task 08
- Task 09

## Scope

- Admin "New quotation request" page with an active-customer picker.
- Contact/delivery snapshot prefilled from the customer profile and saved
  addresses.
- Item entry from three sources:
  - catalog product search;
  - pasted text / uploaded CSV with explicit match suggestions;
  - free-text manual lines.
- Request creation with `source = admin`, `created_by_admin_id`, immutable
  item snapshots, and a generated quotation number.
- Add/edit/remove request items on admin-authored requests only, until the
  request reaches `ACCEPTED`, `REJECTED`, or `CANCELLED`.
- Audit-log every request creation and item mutation with before/after data.
- Manual (free-text) lines accepted by the quotation version builder and
  carried through send, accept, and order conversion.
- Server-side totals remain authoritative.

## Acceptance Criteria

- Only an active registered customer can be selected.
- A request line is either an existing catalog product or a manual line with
  a name; the same catalog product cannot appear twice.
- Admin-created requests store `source = admin` and the creating admin id.
- Customer-submitted requests stay immutable and cannot be edited.
- Manual lines store name/SKU/unit snapshots with `product_id = null` and no
  supplier; they do not form a supplier contact group.
- A quotation version containing manual lines sends normally, and accepting
  it creates order items with `product_id = null` and the manual snapshots.
- Discount/total rules are unchanged and calculated server-side.

## References

- `specification/LogicFlow.md`
- `specification/MoneyAndValidationRules.md`
- `specification/DatabaseFlow.md`
- `docs/quotation-admin-flow-mm.md`
