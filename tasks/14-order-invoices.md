# Task 14 — Order Invoices

## Goal

Issue an immutable invoice for every confirmed order and keep it downloadable by the owning customer and admins, even after cancellation.

## Dependencies

- Task 03
- Task 09
- Task 10
- Task 11

## Scope

- Invoice row and snapshot created automatically at supplier confirmation.
- Invoice number series (`invoice_number_prefix` setting, default `INV`).
- Private invoice PDF with Burmese shaping, generated with mPDF.
- Admin retry/generate endpoint and download endpoints for admin and customer.
- Cancellation voids the invoice and re-renders it with a VOID watermark.
- Backfill command for orders confirmed before this feature shipped.
- Invoice attached to the existing `ORDER_CONFIRMED` email.

## Acceptance Criteria

- Exactly one invoice exists per order; confirming twice does not duplicate it.
- Invoice is issued only after supplier confirmation.
- Customer details, items and totals are snapshotted; later order edits do not change an issued invoice.
- Cancelling the order sets the invoice to `VOID` and keeps the PDF downloadable.
- Customer can download only their own invoice; a foreign order id answers 404.
- Invoice files are private (`storage/app/private/invoices/`) and authorization-protected.
- `php artisan invoices:backfill` issues missing invoices for confirmed orders and skips cancelled/waiting orders.

## References

- `specification/DatabaseFlow.md`
- `specification/StatusDefinitions.md`
- `specification/RolesPermissions.md`
- `laravel-api/api_doc.md`
