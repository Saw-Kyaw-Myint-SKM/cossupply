# Task 16 — Manual Items in the Quotation Request

## Goal

Let a customer add items that are not in the catalog directly on the existing
Request Quotation page, instead of a separate special-request page. The Admin
can then route those manual lines to suppliers and quote them normally.

## Dependencies

- Task 06
- Task 07
- Task 08
- Task 09
- Task 15

## Scope

- The Request Quotation page (`/quotations/new`) accepts a mix of:
  - catalog cart lines (existing behavior);
  - free-text manual lines (`product_name`, optional `unit`, `quantity`).
- A customer can submit with manual lines even when the cart is empty.
- `POST /customer/quotation-requests` stores manual snapshots
  (`product_id = null`, `is_manual = true`) alongside catalog lines.
- The empty cart page links to `/quotations/new`.
- Admin supplier assignment for manual lines (routing only; the customer
  snapshot is untouched).
- Version builder "Add catalog item" so the Admin can replace/augment a manual
  line with a catalog product.

## Acceptance Criteria

- A line is either a catalog product or a manual item with a name; a line with
  neither is rejected with a per-item validation error.
- Manual lines do not trigger catalog/stock/MOQ rules.
- Manual-only requests succeed without a cart.
- The request appears in the admin queue and the customer's My Quotations.
- Admin can assign a supplier to a manual line; catalog lines answer `422`.
- Admin can price manual lines in a version, add a catalog line, send, and the
  customer can accept to create an order with `product_id = null`.
- Existing cart quotation flow and tests remain green.

## References

- `specification/LogicFlow.md`
- `specification/MoneyAndValidationRules.md`
- `docs/quotation-admin-flow-mm.md`
- `laravel-api/api_doc.md`
