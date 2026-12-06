# Task 18 — Excel / CSV Request Imports

## Goal

Let a customer submit an Excel/CSV-only quotation request, keep the parsed
file rows as reference data, and give Admins a dedicated page for those
requests plus the same quotation workflow.

## Decisions

- Customer Excel page: `/quotations/new/excel`; cart/manual items are not
  mixed into an Excel request.
- `.xlsx` and `.csv` are parsed in the browser. The file itself is never
  uploaded or stored.
- One file creates one quotation request.
- Header is optional. Flexible header names and the default
  `name, quantity, unit` column order are supported.
- `SKU` is an optional column. Customers do not need to know it; name matching
  remains the primary fallback.
- Catalog matching is advisory only: SKU exact match, then normalized exact
  name, then up to three possible matches. Ambiguous names stay manual.
- Limits: 5 MB, 500 parsed rows, 100 accepted item rows.
- Invalid rows are kept as `skipped` reference rows with an error reason.
- The customer can edit/remove accepted rows before submit but cannot add a
  row that was not in the file.
- `quotation_items` stays the request source of truth. Import data is
  reference/audit data.
- Admin page: `/admin/excel-requests`, locked to `intake=excel`, in the Sales
  navigation group.
- Admin detail: lazy-loaded import summary and row table.
- A super admin may hard-delete the import row data after the request is
  `ACCEPTED`. The request keeps `intake_channel`, `source_file_name` and
  `import_row_count`, so it stays on the Excel page with a “data deleted”
  badge.
- Existing requests are not backfilled.

## Database

- `quotation_requests`: `intake_channel`, `source_file_name`,
  `import_row_count`.
- `quotation_request_imports`: file metadata and parsed/accepted/skipped
  counts, one row per request.
- `quotation_request_import_rows`: row number, mapped name/SKU/quantity/unit,
  `accepted|skipped` status, an error message, and advisory catalog-match
  fields (`match_status`, `matched_product_id`, `matched_product_name`,
  `suggested_products`).
- `quotation_requests.unmatched_item_count` drives the Admin review filter.

## API

- `POST /customer/quotation-requests/import/matches` returns advisory catalog
  suggestions without creating a request.
- `POST /customer/quotation-requests` accepts an optional `import` object.
- `GET /admin/quotation-requests?intake=excel` filters the queue;
  `needs_review=1` filters Excel requests with unmatched/possible items.
- `GET /admin/quotation-requests/{id}/import` returns reference rows.
- `DELETE /admin/quotation-requests/{id}/import` hard-deletes the row data
  (super admin, `ACCEPTED` only) and writes an audit log.

## cPanel

- The `.xlsx` parser is bundled into the SPA and loaded on demand.
- No server spreadsheet extension, Composer package, file upload limit or
  queue worker is needed.
- Deploy the backend with the normal migration step and the frontend with a
  local `npm run build` + `dist/` upload.
