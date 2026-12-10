# CoSupply API Documentation

Backend: Laravel 12 REST API (this `laravel-api` directory is the project backend).

## Conventions

- Base URL: `http://localhost:8000` (local development).
- API prefix: `/api/v1` (configured in `bootstrap/app.php` as `apiPrefix: 'api/v1'`).
- Authentication: Laravel Sanctum bearer tokens. `Authorization: Bearer <token>`.
- Token abilities: `admin` (Admin account) and `customer` (Customer account).
- Tokens expire after `SANCTUM_EXPIRATION_MINUTES` (default `604800` = 7 days; set `0` to disable). An expired token gets `401 Unauthenticated.`.
- Inactive admins and suspended/inactive customers are rejected on every authenticated request with `403`, and the presented token is revoked even if it was issued before the status change.
- Success envelope: `{"success": true, "data": {...}, "message": "..."}` (`message` optional).
- Endpoints without an authentication row are public: they accept no token and serve guest browsing (`/health`, `/auth/*`, `/admin/login`, `/products`, `/products/{productId}`, `/categories`, `/suppliers`, `/settings/public`).
- Error envelope for application errors: `{"success": false, "message": "..."}`.
- Validation errors use Laravel's default 422 shape: `{"message": "...", "errors": {"field": ["..."]}}`.
- Rate-limited requests use the standard error envelope with `429 Too Many Requests` and a `Retry-After` header. Limits: `POST /auth/register` 10/min per IP; `POST /auth/login` (email identifier) and `POST /admin/login` (email identifier) 5/min per identifier + IP; notification polling routes 120/min per user + IP.
- All money values are integer Myanmar Kyat (MMK). All new-domain status values are UPPERCASE strings.

---

## GET /api/v1/admin/dashboard/stats

### Task

Admin dashboard activity overview: order, quotation-request and requesting-customer totals with an hourly or daily series.

### Specification

- `specification/BusinessRequirements.md` (admin dashboard overview)
- `specification/StatusDefinitions.md` (counts are by creation time; no status filter)

### Method

`GET`

### Path

`/api/v1/admin/dashboard/stats`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any active authenticated admin; no `super_admin` restriction).

### Request

Query parameters (optional):

| Parameter | Type | Rules | Description |
| --- | --- | --- | --- |
| `from` | string | `date_format:Y-m-d` | Inclusive start date in the configured master timezone. Defaults to today. |
| `to` | string | `date_format:Y-m-d`, `after_or_equal:from` | Inclusive end date. Defaults to `from` (or today when both are omitted). |

A one-day range returns 24 hourly buckets. A longer range returns one bucket per calendar day. The maximum range is 366 days. When only one of `from`/`to` is supplied, it is used as both ends of the range.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "range": {
      "from": "2026-12-06",
      "to": "2026-12-06",
      "timezone": "Asia/Yangon",
      "granularity": "hour",
      "bucket_count": 24
    },
    "totals": {
      "orders": 12,
      "quotation_requests": 9,
      "requesting_customers": 7
    },
    "series": [
      {
        "date": "2026-12-06",
        "hour": 0,
        "orders": 0,
        "quotation_requests": 1,
        "requesting_customers": 1
      },
      {
        "date": "2026-12-06",
        "hour": 1,
        "orders": 2,
        "quotation_requests": 1,
        "requesting_customers": 1
      }
    ]
  }
}
```

Notes:

- Counts use `created_at` (creation time), not the order or quotation status.
- `orders` counts every order created in the range, regardless of status.
- `quotation_requests` counts every quotation request created in the range.
- `requesting_customers` is the number of distinct `customer_id` values on those quotation requests.
- Bucket-level `requesting_customers` values are distinct per bucket, so their sum can be larger than the range total.
- The configured `timezone` master setting (fallback `Asia/Yangon`) decides local day and hour boundaries. `granularity` is `hour` when `from` and `to` are the same date and `day` otherwise.
- Daily buckets use `hour: null` and one `date` per calendar day in the range.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"success": false, "message": "The date range cannot exceed 366 days."}` | Range wider than 366 calendar days |
| `422` | Laravel validation shape | Invalid date format, or `to` earlier than `from` |

---

## GET /api/v1/admin/dashboard/counters

### Task

Admin sidebar badges: today's new order and quotation-request totals.

### Specification

- `specification/BusinessRequirements.md` (admin dashboard overview)
- `specification/StatusDefinitions.md` (counts are by creation time; no status filter)

### Method

`GET`

### Path

`/api/v1/admin/dashboard/counters`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any active authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "date": "2026-12-06",
    "timezone": "Asia/Yangon",
    "orders": 3,
    "quotation_requests": 5
  }
}
```

Notes:

- Counts records created today in the configured master timezone (fallback `Asia/Yangon`).
- The counters reset at local midnight and are meant for the admin sidebar badges.
- `orders` counts every order created today, regardless of status.
- `quotation_requests` counts every quotation request created today.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |

---

## GET /api/v1/admin/settings

### Task

Task 03 — Database, Statuses, and Master Settings.

### Specification

- `specification/DatabaseFlow.md` §3 (`settings`), §5 (indexes)
- `specification/StatusDefinitions.md` (master settings are operational configuration; no statuses involved)
- `specification/ImplementationNotes.md` (master settings screen)

### Method

`GET`

### Path

`/api/v1/admin/settings`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any active authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "settings": [
      {
        "key": "company_name",
        "value": "CoSupply",
        "value_type": "string",
        "group_name": "company",
        "label": "Company Name",
        "description": "Displayed on quotations, orders, and receipts.",
        "is_public": true,
        "super_admin_only": false,
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      {
        "key": "quotation_validity_days",
        "value": 7,
        "value_type": "integer",
        "group_name": "quotation",
        "label": "Quotation Validity (Days)",
        "description": "Default number of days a sent quotation stays valid.",
        "is_public": false,
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      {
        "key": "require_receipt_number",
        "value": true,
        "value_type": "boolean",
        "group_name": "payment",
        "label": "Require Receipt Number",
        "description": "Cash collection must record a receipt number.",
        "is_public": false,
        "updated_at": "2026-10-17T05:40:36+00:00"
      }
    ]
  }
}
```

Notes:

- `value` is returned typed according to `value_type` (`string`, `integer`, or `boolean`).
- Settings are ordered by `group_name` then `key`.
- `super_admin_only` marks settings that only a super admin may change. A regular admin receives `403` when a single or bulk update touches one.
- 21 documented keys are seeded by `SettingSeeder` (`company_name`, `company_phone`, `company_email`, `company_address`, `default_currency`, `timezone`, `quotation_number_prefix`, `quotation_validity_days`, `quotation_service_fee_percentage`, `order_number_prefix`, `invoice_number_prefix`, `default_delivery_fee`, `delivery_fee_mode`, `payment_method`, `require_full_payment`, `require_receipt_number`, `storefront_supplier_display`, `ai_support_enabled`, `ai_support_daily_message_limit`, `ai_support_api_key`, `ai_support_model`).
- `ai_support_daily_message_limit`, `ai_support_api_key` and `ai_support_model` are super-admin-only. The daily limit controls the AI support message cap; `AI_SUPPORT_DAILY_MESSAGE_LIMIT` is only the fallback default.
- `ai_support_api_key` has `is_secret: true`; `value` is `null`, `masked_value` contains a safe hint, and `has_value` says whether a key is stored. Send an empty string to clear it and fall back to `DEEPSEEK_API_KEY`. Audit logs redact the value.
- `ai_support_model` accepts `deepseek-flash` or `deepseek-v4-pro`.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |

---

## PUT /api/v1/admin/settings/{key}

### Task

Task 03 — Database, Statuses, and Master Settings.

### Specification

- `specification/DatabaseFlow.md` §3 (`settings`), §4 (audit of changes)
- `specification/MoneyAndValidationRules.md` §3 (service fee percentage rules)
- `specification/StatusDefinitions.md` (allowed enum-like setting values)

### Method

`PUT`

### Path

`/api/v1/admin/settings/{key}` — `{key}` is the setting key, e.g. `/api/v1/admin/settings/quotation_validity_days`.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any active authenticated admin; no `super_admin` restriction).

### Request

```json
{
  "value": 14
}
```

Per-key validation:

| Key | `value_type` | Rules |
| --- | --- | --- |
| `company_name` | string | `required`, string, max 255 |
| `company_phone` | string | `required`, string, max 50 |
| `company_email` | string | `required`, string, email, max 255 |
| `company_address` | string | `required`, string, max 1000 |
| `default_currency` | string | `required`, in `MMK` |
| `timezone` | string | `required`, valid PHP timezone (e.g. `Asia/Yangon`) |
| `quotation_number_prefix` | string | `required`, max 10, alphanumeric |
| `quotation_validity_days` | integer | `required`, integer, min 1 |
| `quotation_service_fee_percentage` | integer | `required`, integer, min 0, max 100 |
| `order_number_prefix` | string | `required`, max 10, alphanumeric |
| `invoice_number_prefix` | string | `required`, max 10, alphanumeric |
| `default_delivery_fee` | integer | `required`, integer, min 0 |
| `delivery_fee_mode` | string | `required`, in `MANUAL_PER_QUOTATION` |
| `payment_method` | string | `required`, in `CASH_ON_DELIVERY` |
| `require_full_payment` | boolean | `required`, boolean |
| `require_receipt_number` | boolean | `required`, boolean |
| `storefront_supplier_display` | string | `required`, in `CARD`, `NAME`, `HIDDEN` |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "setting": {
      "key": "quotation_validity_days",
      "value": 14,
      "value_type": "integer",
      "group_name": "quotation",
      "label": "Quotation Validity (Days)",
      "description": "Default number of days a sent quotation stays valid.",
      "is_public": false,
      "super_admin_only": false,
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  },
  "message": "Setting updated."
}
```

Notes:

- A changed value writes an `audit_logs` row: `action = setting.updated`, `entity_type = setting`, `entity_id = settings.id`, `old_data = {key, value}`, `new_data = {key, value}`, plus the request IP and admin id.
- Submitting the currently stored value is a no-op: no audit row is written and `updated_by_admin_id` stays unchanged.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Setting] unknown_key"}` | Unknown setting key (debug builds also include `exception`/`file`/`trace`) |
| `422` | `{"message": "The value field must be at least 1.", "errors": {"value": ["The value field must be at least 1."]}}` | Value fails the key's typed validation (required) |

---

## PATCH /api/v1/admin/settings

### Task

Task 03 — Database, Statuses, and Master Settings.

### Specification

- `specification/DatabaseFlow.md` §3 (`settings`)
- `specification/MoneyAndValidationRules.md` §3 (service fee percentage rules)

### Method

`PATCH`

### Path

`/api/v1/admin/settings`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any active authenticated admin; no `super_admin` restriction).

### Request

```json
{
  "settings": {
    "quotation_validity_days": 10,
    "require_receipt_number": false,
    "company_name": "CoSupply Trading"
  }
}
```

- `settings` is required, must be a non-empty object.
- Every nested key must be a known setting key; every value is validated against that key's typed rules (same table as PUT).
- The whole batch runs in one database transaction. If any key is unknown or any value is invalid, nothing is persisted (all-or-nothing).

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "settings": [
      {
        "key": "quotation_validity_days",
        "value": 10,
        "value_type": "integer",
        "group_name": "quotation",
        "label": "Quotation Validity (Days)",
        "description": "Default number of days a sent quotation stays valid.",
        "is_public": false,
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      {
        "key": "require_receipt_number",
        "value": false,
        "value_type": "boolean",
        "group_name": "payment",
        "label": "Require Receipt Number",
        "description": "Cash collection must record a receipt number.",
        "is_public": false,
        "updated_at": "2026-10-17T05:40:36+00:00"
      }
    ]
  },
  "message": "Settings updated."
}
```

Notes:

- Response contains the requested settings with their current values (unchanged keys are included).
- Each changed key writes its own `setting.updated` audit row; unchanged keys do not.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The value field must not be greater than 100.", "errors": {"settings.quotation_service_fee_percentage": ["The value field must not be greater than 100."]}}` | A nested value fails its typed validation |
| `422` | `{"message": "Unknown setting key [nope].", "errors": {"settings.nope": ["Unknown setting key [nope]."]}}` | A nested key is not a documented setting |
| `422` | `{"message": "The settings field is required.", "errors": {"settings": ["The settings field is required."]}}` | Missing/empty `settings` object |

---

## GET /api/v1/admin/categories

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`categories`), §4 (foreign-key and integrity rules), §5 (indexes)
- `specification/RolesPermissions.md` §2 (catalog management is admin-only)

### Method

`GET`

### Path

`/api/v1/admin/categories`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `parent_id` | integer, must exist in `categories` |
| `status` | one of `ACTIVE`, `INACTIVE` |
| `search` | string, max 100; matches `name_mm` or `name_en` (LIKE) |
| `sort_by` | one of `created_at`; omit for the default display order |
| `sort_direction` | one of `asc` or `desc`; default `desc` |
| `per_page` | integer 1-100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": "Phones, accessories and home electronics.",
        "image": "categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
        "image_url": "http://localhost:8000/storage/categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
        "sort_order": 0,
        "status": "ACTIVE",
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Ordered by `sort_order`, then `name_en`, then `id`. Pass `sort_by=created_at` with `sort_direction=desc|asc` to order by creation time instead (newest first by default).
- `image` is the path relative to the `public` disk; `image_url` is the absolute `/storage/...` URL and is `null` when no image is stored.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Invalid filter (unknown status, missing parent, `per_page` outside 1–100) |

---

## POST /api/v1/admin/categories

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`categories`)
- `specification/MoneyAndValidationRules.md` §9 (file upload validation)
- `specification/LogicFlow.md` §15 (audit logic)
- `specification/ImplementationNotes.md` §3 (Local Laravel file storage)

### Method

`POST`

### Path

`/api/v1/admin/categories`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data` when an image file is attached.

| Field | Rules |
| --- | --- |
| `name_mm` | required, string, max 255 |
| `name_en` | required, string, max 255 |
| `parent_id` | nullable, integer, must exist in `categories` |
| `slug` | nullable, string, max 255, regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique in `categories` |
| `description` | nullable, string, max 5000 |
| `image` | nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB |
| `sort_order` | nullable, integer, min 0 (default 0) |
| `status` | nullable, one of `ACTIVE`, `INACTIVE` (default `ACTIVE`) |

```json
{
  "name_mm": "အီလက်ထရောနစ်",
  "name_en": "Electronics",
  "parent_id": null,
  "description": "Phones, accessories and home electronics.",
  "sort_order": 0,
  "status": "ACTIVE",
  "image": "<binary image file>"
}
```

Notes:

- When `slug` is omitted it is derived from `name_en` using `Str::slug`. If the derived slug is empty or already taken, the request fails with a `slug` validation error and `slug` must be supplied explicitly.
- Uploaded images are stored on the `public` disk under `categories/` with a random 40-character filename. When the GD extension is available the image is downscaled to a longest edge of 2000px and re-encoded (JPEG/WebP quality 82, PNG compression 8); otherwise the original bytes are stored unchanged.
- The change writes an `audit_logs` row: `action = category.created`, `entity_type = category`, with the new values in `new_data`.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "category": {
      "id": 1,
      "parent_id": null,
      "name_mm": "အီလက်ထရောနစ်",
      "name_en": "Electronics",
      "slug": "electronics",
      "description": "Phones, accessories and home electronics.",
      "image": "categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
      "image_url": "http://localhost:8000/storage/categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
      "sort_order": 0,
      "status": "ACTIVE",
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  },
  "message": "Category created."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The image field must be a file of type: jpeg, jpg, png, webp.", "errors": {"image": ["The image field must be a file of type: jpeg, jpg, png, webp."]}}` | Invalid image type or size |
| `422` | `{"message": "The slug field is required because a slug cannot be generated from name_en.", "errors": {"slug": ["The slug field is required because a slug cannot be generated from name_en."]}}` | Omitted `slug` could not be derived from `name_en` |
| `422` | `{"message": "The slug has already been taken.", "errors": {"slug": ["The slug has already been taken."]}}` | Derived or explicit slug already exists |
| `422` | `{"message": "The name mm field is required.", "errors": {"name_mm": ["The name mm field is required."]}}` | Missing required field (same shape for `name_en`) |

---

## GET /api/v1/admin/categories/{category}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`categories`)

### Method

`GET`

### Path

`/api/v1/admin/categories/{category}` — `{category}` is the numeric category id, e.g. `/api/v1/admin/categories/1`.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "category": {
      "id": 1,
      "parent_id": null,
      "name_mm": "အီလက်ထရောနစ်",
      "name_en": "Electronics",
      "slug": "electronics",
      "description": "Phones, accessories and home electronics.",
      "image": "categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
      "image_url": "http://localhost:8000/storage/categories/9mQ2hR8tK4pLxV7sN1wYbC3dE5fG6jZa.jpg",
      "sort_order": 0,
      "status": "ACTIVE",
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Category] 999"}` | Unknown category id (debug builds also include `exception`/`file`/`trace`) |

---

## PATCH /api/v1/admin/categories/{category}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`categories`)
- `specification/LogicFlow.md` §15 (audit logic)

### Method

`PATCH`

### Path

`/api/v1/admin/categories/{category}` — `{category}` is the numeric category id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data` when a replacement image is attached. All fields are optional (`sometimes`); a supplied field must still satisfy its rules.

| Field | Rules |
| --- | --- |
| `name_mm` | sometimes, required, string, max 255 |
| `name_en` | sometimes, required, string, max 255; the stored slug is not regenerated automatically |
| `parent_id` | sometimes, nullable, integer, must exist in `categories`, must not equal the category's own id |
| `slug` | sometimes, required (non-empty), string, max 255, regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique ignoring the current category |
| `description` | sometimes, nullable, string, max 5000 |
| `image` | sometimes, nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB; replaces the stored image |
| `sort_order` | sometimes, integer, min 0 |
| `status` | sometimes, one of `ACTIVE`, `INACTIVE` |

```json
{
  "name_en": "Home Electronics",
  "status": "INACTIVE",
  "image": "<binary replacement image file>"
}
```

Notes:

- The existing slug is kept unless `slug` is explicitly supplied.
- When a new `image` is uploaded it is stored first; on failure the new file is removed and the old file stays. On success the previous file is deleted after commit.
- An `audit_logs` row (`action = category.updated`) is written only when the stored values actually change.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "category": {
      "id": 1,
      "parent_id": null,
      "name_mm": "အီလက်ထရောနစ်",
      "name_en": "Home Electronics",
      "slug": "electronics",
      "description": "Phones, accessories and home electronics.",
      "image": "categories/3kD8sW1qM6nTzR9xP2vYbC4dE7fG5jHb.png",
      "image_url": "http://localhost:8000/storage/categories/3kD8sW1qM6nTzR9xP2vYbC4dE7fG5jHb.png",
      "sort_order": 0,
      "status": "INACTIVE",
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T06:12:00+00:00"
    }
  },
  "message": "Category updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Category] 999"}` | Unknown category id |
| `422` | `{"message": "A category cannot be its own parent.", "errors": {"parent_id": ["A category cannot be its own parent."]}}` | `parent_id` equals the category id |
| `422` | `{"message": "The slug has already been taken.", "errors": {"slug": ["The slug has already been taken."]}}` | Supplied slug collides with another category |

---

## DELETE /api/v1/admin/categories/{category}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`categories`), §4 (foreign-key and integrity rules)
- `specification/LogicFlow.md` §15 (audit logic)

### Method

`DELETE`

### Path

`/api/v1/admin/categories/{category}` — `{category}` is the numeric category id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": null,
  "message": "Category deleted."
}
```

Notes:

- A `category.deleted` audit row is written with the previous values in `old_data`.
- The stored category image is deleted after the transaction commits.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Category] 999"}` | Unknown category id |
| `409` | `{"success": false, "message": "Category cannot be deleted because it has child categories."}` | Category has subcategories |
| `409` | `{"success": false, "message": "Category cannot be deleted because it has products."}` | Category still has products |
| `409` | `{"success": false, "message": "Category cannot be deleted because it is still referenced."}` | Other foreign keys still reference the category |

---

## GET /api/v1/admin/suppliers

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §4 (supplier data requirements)
- `specification/DatabaseFlow.md` §3 (`suppliers`), §5 (indexes)
- `specification/StatusDefinitions.md` §1 (supplier status)

### Method

`GET`

### Path

`/api/v1/admin/suppliers`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `status` | one of `ACTIVE`, `INACTIVE`, `SUSPENDED` |
| `search` | string, max 100; matches `shop_name`, `company_name` or `phone` (LIKE) |
| `sort_by` | one of `shop_name` or `created_at`; default `shop_name` |
| `sort_direction` | one of `asc` or `desc`; default `asc` |
| `per_page` | integer 1–100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "suppliers": [
      {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": "Yangon Trading Co., Ltd.",
        "contact_person": "Daw Aye",
        "phone": "09123456789",
        "viber_phone": "09123456780",
        "email": "sales@yangontrading.example",
        "logo": "suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
        "logo_url": "http://localhost:8000/storage/suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
        "address": "No. 12, Bo Gyoke Road",
        "city": "Yangon",
        "township": "Lanmadaw",
        "business_description": "Wholesale electronics supplier.",
        "delivery_area": "Yangon",
        "delivery_time": "1-2 days",
        "warranty_policy": "7 days replacement for factory defects.",
        "return_policy": "Returns accepted within 7 days.",
        "status": "ACTIVE",
        "verified": false,
        "products_count": 12,
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Ordered by `shop_name` then `id` by default. Pass `sort_by=created_at` with `sort_direction=asc|desc` to order by creation time.
- `products_count` is only included by the list endpoint (`withCount('products')`).

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Invalid filter, sort option, or `per_page` outside 1–100 |

---

## POST /api/v1/admin/suppliers

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §4 (supplier data requirements)
- `specification/DatabaseFlow.md` §3 (`suppliers`)
- `specification/LogicFlow.md` §2 (admin creates supplier), §15 (audit logic)
- `specification/MoneyAndValidationRules.md` §9 (file upload validation)

### Method

`POST`

### Path

`/api/v1/admin/suppliers`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data` when a logo file is attached.

| Field | Rules |
| --- | --- |
| `shop_name` | required, string, max 255 |
| `company_name` | nullable, string, max 255 |
| `contact_person` | required, string, max 255 |
| `phone` | required, string, max 50 |
| `viber_phone` | nullable, string, max 50 |
| `email` | nullable, email, max 255 |
| `logo` | nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB |
| `address` | required, string, max 1000 |
| `city` | required, string, max 255 |
| `township` | nullable, string, max 255 |
| `business_description` | nullable, string, max 5000 |
| `delivery_area` | nullable, string, max 255 |
| `delivery_time` | nullable, string, max 255 |
| `warranty_policy` | nullable, string, max 5000 |
| `return_policy` | nullable, string, max 5000 |
| `status` | nullable, one of `ACTIVE`, `INACTIVE`, `SUSPENDED` (default `ACTIVE`) |
| `verified` | nullable, boolean (default `false`) |

```json
{
  "shop_name": "Yangon Trading",
  "company_name": "Yangon Trading Co., Ltd.",
  "contact_person": "Daw Aye",
  "phone": "09123456789",
  "viber_phone": "09123456780",
  "email": "sales@yangontrading.example",
  "address": "No. 12, Bo Gyoke Road",
  "city": "Yangon",
  "township": "Lanmadaw",
  "business_description": "Wholesale electronics supplier.",
  "delivery_area": "Yangon",
  "delivery_time": "1-2 days",
  "warranty_policy": "7 days replacement for factory defects.",
  "return_policy": "Returns accepted within 7 days.",
  "status": "ACTIVE",
  "verified": false,
  "logo": "<binary image file>"
}
```

Notes:

- `address` and `city` are required because the `suppliers` table defines them as non-nullable.
- New suppliers start `ACTIVE` and unverified unless `status`/`verified` are supplied.
- The logo is stored on the `public` disk under `suppliers/logos/` (same image handling as category images).
- The change writes an `audit_logs` row: `action = supplier.created`, `entity_type = supplier`.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "supplier": {
      "id": 1,
      "shop_name": "Yangon Trading",
      "company_name": "Yangon Trading Co., Ltd.",
      "contact_person": "Daw Aye",
      "phone": "09123456789",
      "viber_phone": "09123456780",
      "email": "sales@yangontrading.example",
      "logo": "suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "logo_url": "http://localhost:8000/storage/suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "address": "No. 12, Bo Gyoke Road",
      "city": "Yangon",
      "township": "Lanmadaw",
      "business_description": "Wholesale electronics supplier.",
      "delivery_area": "Yangon",
      "delivery_time": "1-2 days",
      "warranty_policy": "7 days replacement for factory defects.",
      "return_policy": "Returns accepted within 7 days.",
      "status": "ACTIVE",
      "verified": false,
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  },
  "message": "Supplier created."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The shop name field is required.", "errors": {"shop_name": ["The shop name field is required."]}}` | Missing required field (same shape for `contact_person`, `phone`, `address`, `city`) |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Unknown supplier status |
| `422` | `{"message": "The logo field must be a file of type: jpeg, jpg, png, webp.", "errors": {"logo": ["The logo field must be a file of type: jpeg, jpg, png, webp."]}}` | Invalid logo type or size |

---

## GET /api/v1/admin/suppliers/{supplier}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`suppliers`)

### Method

`GET`

### Path

`/api/v1/admin/suppliers/{supplier}` — `{supplier}` is the numeric supplier id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "supplier": {
      "id": 1,
      "shop_name": "Yangon Trading",
      "company_name": "Yangon Trading Co., Ltd.",
      "contact_person": "Daw Aye",
      "phone": "09123456789",
      "viber_phone": "09123456780",
      "email": "sales@yangontrading.example",
      "logo": "suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "logo_url": "http://localhost:8000/storage/suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "address": "No. 12, Bo Gyoke Road",
      "city": "Yangon",
      "township": "Lanmadaw",
      "business_description": "Wholesale electronics supplier.",
      "delivery_area": "Yangon",
      "delivery_time": "1-2 days",
      "warranty_policy": "7 days replacement for factory defects.",
      "return_policy": "Returns accepted within 7 days.",
      "status": "ACTIVE",
      "verified": false,
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  }
}
```

Notes:

- `products_count` is not included by this endpoint; use the list endpoint (or the products list filtered by `supplier_id`).

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Supplier] 999"}` | Unknown supplier id |

---

## PATCH /api/v1/admin/suppliers/{supplier}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §4 (supplier data requirements)
- `specification/DatabaseFlow.md` §3 (`suppliers`)
- `specification/StatusDefinitions.md` §1 (supplier status), §2 (inactive/suspended suppliers cannot publish new products)
- `specification/LogicFlow.md` §15 (audit logic)

### Method

`PATCH`

### Path

`/api/v1/admin/suppliers/{supplier}` — `{supplier}` is the numeric supplier id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data` when a replacement logo is attached. All fields are optional (`sometimes`); a supplied field must still satisfy its rules.

| Field | Rules |
| --- | --- |
| `shop_name` | sometimes, required, string, max 255 |
| `company_name` | sometimes, nullable, string, max 255 |
| `contact_person` | sometimes, required, string, max 255 |
| `phone` | sometimes, required, string, max 50 |
| `viber_phone` | sometimes, nullable, string, max 50 |
| `email` | sometimes, nullable, email, max 255 |
| `logo` | sometimes, nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB; replaces the stored logo |
| `address` | sometimes, required, string, max 1000 |
| `city` | sometimes, required, string, max 255 |
| `township` | sometimes, nullable, string, max 255 |
| `business_description` | sometimes, nullable, string, max 5000 |
| `delivery_area` | sometimes, nullable, string, max 255 |
| `delivery_time` | sometimes, nullable, string, max 255 |
| `warranty_policy` | sometimes, nullable, string, max 5000 |
| `return_policy` | sometimes, nullable, string, max 5000 |
| `status` | sometimes, one of `ACTIVE`, `INACTIVE`, `SUSPENDED` |
| `verified` | sometimes, boolean |

```json
{
  "status": "INACTIVE",
  "verified": true
}
```

Notes:

- Suppliers are never deleted: there is no `DELETE /api/v1/admin/suppliers/{supplier}` route. Deactivate a supplier by setting `status` to `INACTIVE` or `SUSPENDED`.
- Setting a supplier to `INACTIVE`/`SUSPENDED` does not cascade to already published products, but blocks new publish transitions (`PATCH /api/v1/admin/products/{product}/status` with `status = PUBLISHED`).
- An `audit_logs` row (`action = supplier.updated`) is written only when the stored values actually change.
- Replaced logos are removed from the `public` disk after commit.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "supplier": {
      "id": 1,
      "shop_name": "Yangon Trading",
      "company_name": "Yangon Trading Co., Ltd.",
      "contact_person": "Daw Aye",
      "phone": "09123456789",
      "viber_phone": "09123456780",
      "email": "sales@yangontrading.example",
      "logo": "suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "logo_url": "http://localhost:8000/storage/suppliers/logos/7rT1pQ9sLm4NxV2wZa8bYc6dE3fG5jHk.png",
      "address": "No. 12, Bo Gyoke Road",
      "city": "Yangon",
      "township": "Lanmadaw",
      "business_description": "Wholesale electronics supplier.",
      "delivery_area": "Yangon",
      "delivery_time": "1-2 days",
      "warranty_policy": "7 days replacement for factory defects.",
      "return_policy": "Returns accepted within 7 days.",
      "status": "INACTIVE",
      "verified": true,
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T06:20:11+00:00"
    }
  },
  "message": "Supplier updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Supplier] 999"}` | Unknown supplier id |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Unknown supplier status |
| `422` | `{"message": "The verified field must be true or false.", "errors": {"verified": ["The verified field must be true or false."]}}` | `verified` is not boolean |

---

## GET /api/v1/admin/products

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §5 (product requirements)
- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`), §5 (indexes)
- `specification/StatusDefinitions.md` §2 (product status), §3 (stock status)

### Method

`GET`

### Path

`/api/v1/admin/products`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `status` | one of `DRAFT`, `PUBLISHED`, `HIDDEN`, `OUT_OF_STOCK` |
| `category_id` | integer, must exist in `categories` |
| `supplier_id` | integer, must exist in `suppliers` |
| `search` | string, max 100; matches `name_mm`, `name_en`, `sku`, `brand` or `model` (LIKE) |
| `sort_by` | one of `created_at`; default `created_at` |
| `sort_direction` | one of `asc` or `desc`; default `desc` |
| `per_page` | integer 1–100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": 1,
        "supplier_id": 1,
        "category_id": 1,
        "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
        "name_en": "Plastic Chair",
        "slug": "plastic-chair",
        "sku": "CHAIR-001",
        "brand": "CoSupply",
        "model": "PC-100",
        "description": "Stackable plastic chair.",
        "specification": "Polypropylene, 42cm seat height.",
        "size": "M",
        "color": "Blue",
        "unit": "pcs",
        "package_size": "1",
        "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
        "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
        "status": "DRAFT",
        "category": {
          "id": 1,
          "parent_id": null,
          "name_mm": "အီလက်ထရောနစ်",
          "name_en": "Electronics",
          "slug": "electronics",
          "description": "Phones, accessories and home electronics.",
          "image": null,
          "image_url": null,
          "sort_order": 0,
          "status": "ACTIVE",
          "created_at": "2026-10-17T05:40:36+00:00",
          "updated_at": "2026-10-17T05:40:36+00:00"
        },
        "supplier": {
          "id": 1,
          "shop_name": "Yangon Trading",
          "company_name": "Yangon Trading Co., Ltd.",
          "contact_person": "Daw Aye",
          "phone": "09123456789",
          "viber_phone": "09123456780",
          "email": "sales@yangontrading.example",
          "logo": null,
          "logo_url": null,
          "address": "No. 12, Bo Gyoke Road",
          "city": "Yangon",
          "township": "Lanmadaw",
          "business_description": "Wholesale electronics supplier.",
          "delivery_area": "Yangon",
          "delivery_time": "1-2 days",
          "warranty_policy": "7 days replacement for factory defects.",
          "return_policy": "Returns accepted within 7 days.",
          "status": "ACTIVE",
          "verified": false,
          "created_by_admin_id": 1,
          "created_at": "2026-10-17T05:40:36+00:00",
          "updated_at": "2026-10-17T05:40:36+00:00"
        },
        "price": {
          "id": 1,
          "retail_price": 5000,
          "wholesale_price": null,
          "discount_price": null,
          "minimum_order_quantity": 1,
          "price_valid_until": null,
          "last_updated_at": "2026-10-17T05:40:36+00:00"
        },
        "stock": {
          "id": 1,
          "stock_quantity": 20,
          "stock_status": "IN_STOCK",
          "last_confirmed_at": "2026-10-17T05:40:36+00:00",
          "supplier_note": "Confirmed by supplier"
        },
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Ordered newest first (`created_at` desc, then `id` desc) by default. Pass `sort_by=created_at` with `sort_direction=asc` to return the oldest products first.
- Each item embeds its `category`, `supplier`, first `price` row and `stock` row; `price` and `stock` are `null` when no row exists.
- Only the first (oldest) price row per product is embedded; all money values are integer MMK.
- Each item includes `variants_count`. The `variants` array itself is only embedded by the detail, create and update responses.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Invalid filter or `per_page` outside 1–100 |

---

## POST /api/v1/admin/products

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §5 (product requirements)
- `specification/LogicFlow.md` §3 (admin creates product), §4 (cart eligibility), §15 (audit logic)
- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`)
- `specification/StatusDefinitions.md` §2 (product status), §3 (stock status)
- `specification/MoneyAndValidationRules.md` §1 (integer MMK), §9 (file upload validation)

### Method

`POST`

### Path

`/api/v1/admin/products`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data`. The price and stock fields are flat ("embedded") fields of the same request.

| Field | Rules |
| --- | --- |
| `supplier_id` | required, integer, must exist in `suppliers` |
| `category_id` | required, integer, must exist in `categories` |
| `name_mm` | required, string, max 255 |
| `name_en` | nullable, string, max 255 (used to derive `slug` when omitted) |
| `slug` | nullable, string, max 255, regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique in `products` |
| `sku` | nullable, string, max 100 |
| `brand` | nullable, string, max 255 |
| `model` | nullable, string, max 255 |
| `description` | nullable, string, max 5000 |
| `specification` | nullable, string, max 5000 |
| `size` | nullable, string, max 100 |
| `color` | nullable, string, max 100 |
| `unit` | required, string, max 50 |
| `package_size` | nullable, string, max 100 |
| `photo` | nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB |
| `status` | nullable, one of `DRAFT`, `PUBLISHED` (default `DRAFT`) |
| `retail_price` | required, integer, min 1 (MMK) |
| `wholesale_price` | nullable, integer, min 0 (MMK) |
| `discount_price` | nullable, integer, min 0 (MMK), must not exceed `retail_price` |
| `minimum_order_quantity` | nullable, integer, min 1 (default 1) |
| `price_valid_until` | nullable, date |
| `stock_quantity` | nullable, integer, min 0 |
| `stock_status` | nullable, one of `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, `PRE_ORDER`, `SUPPLIER_CONFIRMATION_REQUIRED` |
| `supplier_note` | nullable, string, max 1000 |
| `variants` | nullable array, max 50. Each item is a variant (see below). Omit or send an empty array for a product with no variants. |
| `variants_sync` | optional boolean. On update, when present the server syncs the stored variants to exactly the submitted list (missing rows are deleted). |

```json
{
  "supplier_id": 1,
  "category_id": 1,
  "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
  "name_en": "Plastic Chair",
  "unit": "pcs",
  "retail_price": 5000,
  "minimum_order_quantity": 1,
  "stock_quantity": 20,
  "stock_status": "IN_STOCK",
  "supplier_note": "Confirmed by supplier",
  "status": "DRAFT",
  "photo": "<binary image file>",
  "variants": [
    {
      "name": "Red / M",
      "sku": "TS-RED-M",
      "retail_price": 6000,
      "stock_quantity": 5,
      "stock_status": "IN_STOCK",
      "photo": "<binary image file>"
    }
  ]
}
```

Variant item fields (multipart keys are `variants[i][...]`, e.g. `variants[0][name]`):

| Field | Rules |
| --- | --- |
| `name` | nullable, string, max 255; required when `attributes` is absent. Unique within the product |
| `attributes` | optional legacy field: associative array, 1–3 entries; each name and value is a non-empty string, max 100. When `name` is omitted the server derives it from these attributes |
| `sku` | nullable, string, max 100; unique within the product |
| `photo` | nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB. When omitted the parent product photo is used for display |
| `retail_price` | nullable, integer, min 1 (required before the product is published) |
| `wholesale_price` | nullable, integer, min 0 |
| `discount_price` | nullable, integer, min 0, must not exceed the variant `retail_price` |
| `minimum_order_quantity` | nullable, integer, min 1 (default 1) |
| `price_valid_until` | nullable, date |
| `stock_quantity` | nullable, integer, min 0 |
| `stock_status` | nullable, one of the stock status values; defaults to `SUPPLIER_CONFIRMATION_REQUIRED` |
| `supplier_note` | nullable, string, max 1000 |
| `id` | update only: integer, must belong to the product being updated |

Notes for variants:

- Variants are optional. A product with no `variants` rows remains a complete single product; the response then returns `"variants": null` with `"variants_count": 0`.
- Duplicate variant names (or legacy attribute combinations), duplicate SKUs within the same product, and `discount_price > retail_price` return `422` keyed by `variants.<index>.<field>`.
- Each variant gets its own generated `slug`, price and stock values; `price_updated_at` and `stock_confirmed_at` follow the current admin.
- Publishing a product with variants requires every variant to have `retail_price > 0`; the parent product's own publish rules still apply.
- Audit rows: `product.variant_created`, `product.variant_updated`, and `product.variant_deleted`.

Notes:

- When `slug` is omitted it is derived from `name_en` using `Str::slug`; if the derived slug is empty (for example `name_en` is omitted or contains no slug-able characters) or already taken, the request fails with a `slug` validation error.
- The photo is optional. When uploaded it is stored on the `public` disk under `products/` with a random 40-character filename; if the create fails, the stored photo is deleted.
- A price row is always written from the price fields (`retail_price` is required). The `product_prices.updated_by_admin_id` and `last_updated_at` are set to the current admin and now.
- A stock row is written when any of `stock_quantity`, `stock_status`, `supplier_note` is present. Its `supplier_id` follows the product supplier, `last_confirmed_at` is now, `confirmed_by_admin_id` is the current admin, and `stock_status` defaults to `SUPPLIER_CONFIRMATION_REQUIRED` when omitted.
- Creating with `status = PUBLISHED` immediately applies the publish rules: supplier must be `ACTIVE`, category must be `ACTIVE`, and `retail_price` must be > 0. Violations return `422` with errors keyed by `supplier_id`, `category_id` and/or `retail_price`, and nothing is persisted.
- Audit rows: `product.created`, plus `product.price_updated` and `product.stock_updated`.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "product": {
      "id": 1,
      "supplier_id": 1,
      "category_id": 1,
      "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
      "name_en": "Plastic Chair",
      "slug": "plastic-chair",
      "sku": null,
      "brand": null,
      "model": null,
      "description": null,
      "specification": null,
      "size": null,
      "color": null,
      "unit": "pcs",
      "package_size": null,
      "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "status": "DRAFT",
      "category": {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": null,
        "image": null,
        "image_url": null,
        "sort_order": 0,
        "status": "ACTIVE",
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "supplier": {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": null,
        "contact_person": "Daw Aye",
        "phone": "09123456789",
        "viber_phone": null,
        "email": null,
        "logo": null,
        "logo_url": null,
        "address": "No. 12, Bo Gyoke Road",
        "city": "Yangon",
        "township": null,
        "business_description": null,
        "delivery_area": null,
        "delivery_time": null,
        "warranty_policy": null,
        "return_policy": null,
        "status": "ACTIVE",
        "verified": false,
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "price": {
        "id": 1,
        "retail_price": 5000,
        "wholesale_price": null,
        "discount_price": null,
        "minimum_order_quantity": 1,
        "price_valid_until": null,
        "last_updated_at": "2026-10-17T05:40:36+00:00"
      },
      "stock": {
        "id": 1,
        "stock_quantity": 20,
        "stock_status": "IN_STOCK",
        "last_confirmed_at": "2026-10-17T05:40:36+00:00",
        "supplier_note": "Confirmed by supplier"
      },
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  },
  "message": "Product created."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `422` | `{"message": "The supplier id field is required.", "errors": {"supplier_id": ["The supplier id field is required."]}}` | Missing required field (same shape for `category_id`, `name_mm`, `unit`, `retail_price`) |
| `422` | `{"message": "The discount price must not be greater than the retail price.", "errors": {"discount_price": ["The discount price must not be greater than the retail price."]}}` | `discount_price` exceeds `retail_price` |
| `422` | `{"message": "The slug has already been taken.", "errors": {"slug": ["The slug has already been taken."]}}` | Derived or explicit slug already exists |
| `422` | `{"message": "The product supplier must exist and be active before publishing. (and 1 more error)", "errors": {"supplier_id": ["The product supplier must exist and be active before publishing."], "retail_price": ["A retail price greater than zero is required before publishing a product."]}}` | `status = PUBLISHED` fails the publish rules |
| `422` | `{"message": "The selected stock status is invalid.", "errors": {"stock_status": ["The selected stock status is invalid."]}}` | Unknown stock status |

---

## GET /api/v1/admin/products/{product}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §5 (product requirements)
- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`)

### Method

`GET`

### Path

`/api/v1/admin/products/{product}` — `{product}` is the numeric product id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "product": {
      "id": 1,
      "supplier_id": 1,
      "category_id": 1,
      "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
      "name_en": "Plastic Chair",
      "slug": "plastic-chair",
      "sku": "CHAIR-001",
      "brand": "CoSupply",
      "model": "PC-100",
      "description": "Stackable plastic chair.",
      "specification": "Polypropylene, 42cm seat height.",
      "size": "M",
      "color": "Blue",
      "unit": "pcs",
      "package_size": "1",
      "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "status": "DRAFT",
      "category": {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": null,
        "image": null,
        "image_url": null,
        "sort_order": 0,
        "status": "ACTIVE",
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "supplier": {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": null,
        "contact_person": "Daw Aye",
        "phone": "09123456789",
        "viber_phone": null,
        "email": null,
        "logo": null,
        "logo_url": null,
        "address": "No. 12, Bo Gyoke Road",
        "city": "Yangon",
        "township": null,
        "business_description": null,
        "delivery_area": null,
        "delivery_time": null,
        "warranty_policy": null,
        "return_policy": null,
        "status": "ACTIVE",
        "verified": false,
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "price": {
        "id": 1,
        "retail_price": 5000,
        "wholesale_price": null,
        "discount_price": null,
        "minimum_order_quantity": 1,
        "price_valid_until": null,
        "last_updated_at": "2026-10-17T05:40:36+00:00"
      },
      "stock": {
        "id": 1,
        "stock_quantity": 20,
        "stock_status": "IN_STOCK",
        "last_confirmed_at": "2026-10-17T05:40:36+00:00",
        "supplier_note": "Confirmed by supplier"
      },
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T05:40:36+00:00"
    }
  }
}
```

Notes:

- `variants` is the full variant list, or `null` when the product has no variants; `variants_count` is its size.
- Each variant carries its own price and stock values. When a variant has no photo, `photo_url` falls back to the product photo URL.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Product] 999"}` | Unknown product id |

---

## PATCH /api/v1/admin/products/{product}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §5 (product requirements)
- `specification/LogicFlow.md` §3 (admin creates product), §15 (audit logic)
- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`)

### Method

`PATCH`

### Path

`/api/v1/admin/products/{product}` — `{product}` is the numeric product id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

Send as `multipart/form-data` when a replacement photo is attached. All fields are optional (`sometimes`); a supplied field must still satisfy its rules.

| Field | Rules |
| --- | --- |
| `supplier_id` | sometimes, required, integer, must exist in `suppliers` |
| `category_id` | sometimes, required, integer, must exist in `categories` |
| `name_mm` | sometimes, required, string, max 255 |
| `name_en` | sometimes, nullable, string, max 255 |
| `slug` | sometimes, required (non-empty), string, max 255, regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique ignoring the current product |
| `sku` | sometimes, nullable, string, max 100 |
| `brand` | sometimes, nullable, string, max 255 |
| `model` | sometimes, nullable, string, max 255 |
| `description` | sometimes, nullable, string, max 5000 |
| `specification` | sometimes, nullable, string, max 5000 |
| `size` | sometimes, nullable, string, max 100 |
| `color` | sometimes, nullable, string, max 100 |
| `unit` | sometimes, required, string, max 50 |
| `package_size` | sometimes, nullable, string, max 100 |
| `photo` | sometimes, nullable, file: `jpeg`, `jpg`, `png`, `webp`, max 2048 KB; replaces the stored photo |
| `retail_price` | sometimes, required, integer, min 1 (MMK) |
| `wholesale_price` | sometimes, nullable, integer, min 0 (MMK) |
| `discount_price` | sometimes, nullable, integer, min 0 (MMK), must not exceed the effective retail price |
| `minimum_order_quantity` | sometimes, integer, min 1 |
| `price_valid_until` | sometimes, nullable, date |
| `stock_quantity` | sometimes, nullable, integer, min 0 |
| `stock_status` | sometimes, nullable, one of `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, `PRE_ORDER`, `SUPPLIER_CONFIRMATION_REQUIRED` |
| `supplier_note` | sometimes, nullable, string, max 1000 |
| `variants` | sometimes, nullable array, max 50; same item fields as create, plus `id` for existing rows |
| `variants_sync` | sometimes boolean. When true, the stored variants are synced to exactly the submitted list: existing ids are updated, rows without an id are created, and omitted rows are deleted |

```json
{
  "name_en": "Plastic Chair Deluxe",
  "retail_price": 6500,
  "stock_status": "LOW_STOCK",
  "photo": "<binary replacement image file>",
  "variants_sync": true,
  "variants": [
    {
      "id": 4,
      "name": "Red / M",
      "sku": "TS-RED-M",
      "retail_price": 6000
    },
    {
      "name": "Blue / M",
      "retail_price": 6500
    }
  ]
}
```

Notes:

- `status` is not accepted here; use `PATCH /api/v1/admin/products/{product}/status`.
- `variants` is optional. Without `variants` or `variants_sync` the stored variants are untouched. Sending `variants_sync` with an empty `variants` list deletes all variants.
- `slug` is only changed when explicitly supplied; otherwise the existing slug is kept.
- When `discount_price` is supplied without `retail_price`, the comparison uses the stored (effective) retail price.
- The replacement photo is stored first; on failure the new file is removed and the old photo stays. On success the previous file is deleted after commit.
- Audit rows are written only for values that actually change: `product.updated`, `product.price_updated` and/or `product.stock_updated`.
- Variant changes write `product.variant_created`, `product.variant_updated`, and `product.variant_deleted` audit rows.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "product": {
      "id": 1,
      "supplier_id": 1,
      "category_id": 1,
      "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
      "name_en": "Plastic Chair Deluxe",
      "slug": "plastic-chair",
      "sku": "CHAIR-001",
      "brand": "CoSupply",
      "model": "PC-100",
      "description": "Stackable plastic chair.",
      "specification": "Polypropylene, 42cm seat height.",
      "size": "M",
      "color": "Blue",
      "unit": "pcs",
      "package_size": "1",
      "photo": "products/8nB3vK6mQ1wZxT5rYp2dC4eF7gH9jLsA.png",
      "photo_url": "http://localhost:8000/storage/products/8nB3vK6mQ1wZxT5rYp2dC4eF7gH9jLsA.png",
      "status": "DRAFT",
      "category": {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": null,
        "image": null,
        "image_url": null,
        "sort_order": 0,
        "status": "ACTIVE",
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "supplier": {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": null,
        "contact_person": "Daw Aye",
        "phone": "09123456789",
        "viber_phone": null,
        "email": null,
        "logo": null,
        "logo_url": null,
        "address": "No. 12, Bo Gyoke Road",
        "city": "Yangon",
        "township": null,
        "business_description": null,
        "delivery_area": null,
        "delivery_time": null,
        "warranty_policy": null,
        "return_policy": null,
        "status": "ACTIVE",
        "verified": false,
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "price": {
        "id": 1,
        "retail_price": 6500,
        "wholesale_price": null,
        "discount_price": null,
        "minimum_order_quantity": 1,
        "price_valid_until": null,
        "last_updated_at": "2026-10-17T06:30:45+00:00"
      },
      "stock": {
        "id": 1,
        "stock_quantity": 20,
        "stock_status": "LOW_STOCK",
        "last_confirmed_at": "2026-10-17T06:30:45+00:00",
        "supplier_note": "Confirmed by supplier"
      },
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T06:30:45+00:00"
    }
  },
  "message": "Product updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Product] 999"}` | Unknown product id |
| `422` | `{"message": "The slug has already been taken.", "errors": {"slug": ["The slug has already been taken."]}}` | Supplied slug collides with another product |
| `422` | `{"message": "The discount price must not be greater than the retail price.", "errors": {"discount_price": ["The discount price must not be greater than the retail price."]}}` | `discount_price` exceeds the effective retail price |
| `422` | `{"message": "The selected stock status is invalid.", "errors": {"stock_status": ["The selected stock status is invalid."]}}` | Unknown stock status |

---

## PATCH /api/v1/admin/products/{product}/status

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/LogicFlow.md` §3 (admin creates product), §15 (audit logic)
- `specification/StatusDefinitions.md` §2 (product status), §1 (supplier status)
- `specification/BusinessRequirements.md` §5 (product requirements)

### Method

`PATCH`

### Path

`/api/v1/admin/products/{product}/status` — `{product}` is the numeric product id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

```json
{
  "status": "PUBLISHED"
}
```

- `status` is required and must be one of `DRAFT`, `PUBLISHED`, `HIDDEN`, `OUT_OF_STOCK`.
- A transition to `PUBLISHED` applies the publish rules: the product's supplier must be `ACTIVE`, its category must be `ACTIVE`, and its retail price must be > 0. Any failing condition returns `422` keyed by `supplier_id`, `category_id` and/or `retail_price`, and the status is not changed. Photos are optional.
- Submitting the product's current status is an idempotent no-op: `200 OK` is returned and no audit row is written.
- A successful change writes a `product.status_updated` audit row with `old_data = {status}` and `new_data = {status}`.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "product": {
      "id": 1,
      "supplier_id": 1,
      "category_id": 1,
      "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
      "name_en": "Plastic Chair",
      "slug": "plastic-chair",
      "sku": "CHAIR-001",
      "brand": "CoSupply",
      "model": "PC-100",
      "description": "Stackable plastic chair.",
      "specification": "Polypropylene, 42cm seat height.",
      "size": "M",
      "color": "Blue",
      "unit": "pcs",
      "package_size": "1",
      "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "status": "PUBLISHED",
      "category": {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": null,
        "image": null,
        "image_url": null,
        "sort_order": 0,
        "status": "ACTIVE",
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "supplier": {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": null,
        "contact_person": "Daw Aye",
        "phone": "09123456789",
        "viber_phone": null,
        "email": null,
        "logo": null,
        "logo_url": null,
        "address": "No. 12, Bo Gyoke Road",
        "city": "Yangon",
        "township": null,
        "business_description": null,
        "delivery_area": null,
        "delivery_time": null,
        "warranty_policy": null,
        "return_policy": null,
        "status": "ACTIVE",
        "verified": false,
        "created_by_admin_id": 1,
        "created_at": "2026-10-17T05:40:36+00:00",
        "updated_at": "2026-10-17T05:40:36+00:00"
      },
      "price": {
        "id": 1,
        "retail_price": 5000,
        "wholesale_price": null,
        "discount_price": null,
        "minimum_order_quantity": 1,
        "price_valid_until": null,
        "last_updated_at": "2026-10-17T05:40:36+00:00"
      },
      "stock": {
        "id": 1,
        "stock_quantity": 20,
        "stock_status": "IN_STOCK",
        "last_confirmed_at": "2026-10-17T05:40:36+00:00",
        "supplier_note": "Confirmed by supplier"
      },
      "created_by_admin_id": 1,
      "created_at": "2026-10-17T05:40:36+00:00",
      "updated_at": "2026-10-17T06:40:12+00:00"
    }
  },
  "message": "Product status updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Product] 999"}` | Unknown product id |
| `422` | `{"message": "The selected status is invalid.", "errors": {"status": ["The selected status is invalid."]}}` | Unknown product status |
| `422` | `{"message": "The product supplier must exist and be active before publishing.", "errors": {"supplier_id": ["The product supplier must exist and be active before publishing."]}}` | Publish transition fails (same shape for `category_id`, `retail_price`) |

---

## DELETE /api/v1/admin/products/{product}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`), §4 (foreign-key and integrity rules)
- `specification/LogicFlow.md` §15 (audit logic)

### Method

`DELETE`

### Path

`/api/v1/admin/products/{product}` — `{product}` is the numeric product id.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": null,
  "message": "Product deleted."
}
```

Notes:

- The product's price and stock rows are deleted in the same transaction as the product.
- A `product.deleted` audit row is written with the previous values in `old_data`; the stored photo is deleted after commit.
- Products referenced by quotation items, quotation version items or order items cannot be deleted.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"message": "No query results for model [App\\Models\\Product] 999"}` | Unknown product id |
| `409` | `{"success": false, "message": "Product cannot be deleted because it is referenced by quotation or order records."}` | Product is referenced by `quotation_items`, `quotation_version_items` or `order_items` |
| `409` | `{"success": false, "message": "Product cannot be deleted because it is still referenced by quotation or order records."}` | A foreign key still restricts the delete |

---

## POST /api/v1/admin/products/generate-sku

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/BusinessRequirements.md` §5 (product requirements: `products.sku` and `product_variants.sku`)

### Method

`POST`

### Path

`/api/v1/admin/products/generate-sku`

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

JSON body:

| Parameter | Rules |
| --- | --- |
| `scope` | required; one of `product` or `variant` |
| `base` | optional string, max 100; the SKU currently typed into the form, preferred as a variant prefix |
| `name_en` | optional string, max 255; English product name, first prefix source |
| `brand` | optional string, max 255; second prefix source |
| `model` | optional string, max 255; third prefix source |
| `product_id` | optional integer, must exist in `products`; whose stored variants to compare against |
| `variant_name` | optional string, max 255; the variant label the suffix is derived from |
| `variant_index` | optional integer, 1–50; 1-based row number, used when `variant_name` has no A–Z0–9 characters |
| `exclude_variant_id` | optional integer, must exist in `product_variants`; left out of the collision check so a row can keep its own code |
| `existing_skus` | optional array of at most 50 strings, each max 100; the SKUs already shown in the form |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "sku": "OFFICE-CHAIR-7K2P"
  }
}
```

Notes:

- `scope = product` builds `<PREFIX>-<CODE>`. The prefix is the first usable of `name_en`, `brand`, `model` — uppercased, non-alphanumerics folded to `-`, and non-Latin-authored text skipped so a Burmese name never becomes a mangled prefix — falling back to `SKU`. The code is 4 characters drawn from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no `I`, `O`, `0`, `1`), retried until it is not already in `products.sku` (case-insensitive), then counted as `-1`, `-2`, … if the random codes keep colliding.
- `scope = variant` builds `<PRODUCT>-<VARIANT NAME>`. The prefix is the first usable of `base`, the stored product's `sku`, `name_en`, the stored product's `name_en`, `brand`, `model`, falling back to `SKU`; the suffix is the first usable segment of `variant_name`, falling back to `V<variant_index>` when the label has no A–Z0–9 characters — the normal case for a Burmese label such as `အနီ` → `V1`. Candidates are compared with `existing_skus` and the product's stored `product_variants.sku` rows (case-insensitive, matching the unique index on (`product_id`, `sku`)); collisions append `-2`, `-3`, … .
- The value is only generated, never saved: the form still submits it through `POST`/`PATCH /api/v1/admin/products`.
- Both `sku` columns are `string(100)`, and a generated value never exceeds 100 characters.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `409` | `{"success": false, "message": "A free SKU could not be generated. Adjust the name and try again."}` | No free product SKU left after every attempt |
| `409` | `{"success": false, "message": "A free SKU could not be generated. Rename the variant and try again."}` | No free variant SKU left after every attempt |
| `422` | `{"message": "The scope field is required.", "errors": {"scope": ["The scope field is required."]}}` | Missing `scope` |
| `422` | `{"message": "The selected scope is invalid.", "errors": {"scope": ["The selected scope is invalid."]}}` | `scope` is not `product` or `variant` |
| `422` | `{"message": "The selected product id is invalid.", "errors": {"product_id": ["The selected product id is invalid."]}}` | `product_id` does not exist |
| `422` | `{"message": "The variant index must be at least 1.", "errors": {"variant_index": ["The variant index must be at least 1."]}}` | `variant_index` below 1 |

---

## GET /api/v1/admin/files/{path}

### Task

Task 04 — Catalog, Suppliers, Products, and Media.

### Specification

- `specification/TechnicalArchitecture.md` §6 (files and media: private assets are served only after authorization)
- `specification/MoneyAndValidationRules.md` §9 (private uploads: store outside public storage, require authorization, log admin action)
- `specification/ImplementationNotes.md` §3 (Local Laravel file storage)
- `specification/RolesPermissions.md` §3 (security rules)

### Method

`GET`

### Path

`/api/v1/admin/files/{path}` — `{path}` is a relative path inside the private `local` disk (`storage/app/private`), e.g. `/api/v1/admin/files/receipts/2026/receipt-001.pdf`. The route uses a catch-all segment so nested paths are supported.

### Authentication

Required. `auth:sanctum` bearer token with the `admin` ability.

### Roles

Admin (any authenticated admin; no `super_admin` restriction).

### Request

No body, no query parameters. The relative path is the only input.

### Success response

`200 OK` — streamed binary file (not JSON). Example response headers:

```text
Content-Type: application/pdf
Content-Length: 48123
Content-Disposition: inline; filename="receipt-001.pdf"
```

Notes:

- Private files (receipt PDFs, cash payment proofs, customer signatures, supplier communication attachments) are stored on the `local` disk and are never exposed through a public `/storage/...` URL.
- The response is streamed from the private disk after the admin check; the JSON envelope does not apply to successful downloads.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Token without the `admin` ability |
| `404` | `{"success": false, "message": "File not found."}` | File missing, or the path is unsafe (absolute path, drive letter, `.`/`..` segments, empty segments, backslash traversal, null byte) — unsafe paths are indistinguishable from missing files |

---

## GET /api/v1/products

### Task

Task 05 — Public Catalog and Cart.

### Specification

- `specification/RolesPermissions.md` §1 (Guest: product list, search/filter, product detail), §2 (permission matrix: view published products), §3 (supplier contact info is exposed only as far as needed)
- `specification/BusinessRequirements.md` §3 (Customer Requirements → Guest Customer), §5 (Product Requirements)
- `specification/LogicFlow.md` §4 (Customer Browsing and Cart)
- `specification/DatabaseFlow.md` §3 (`products`, `product_prices`, `product_stocks`), §5 (indexes)
- `specification/StatusDefinitions.md` §2 (product status), §3 (stock status)

### Method

`GET`

### Path

`/api/v1/products`

### Authentication

None — public endpoint. No token is required.

### Roles

Guest, Customer, Admin.

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `search` | string, max 100; matches `name_mm`, `name_en`, `sku`, `brand` or `model` (LIKE) |
| `category_id` | integer, must exist in `categories` |
| `supplier_id` | integer, must exist in `suppliers` |
| `stock_status` | one of `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, `PRE_ORDER`, `SUPPLIER_CONFIRMATION_REQUIRED` |
| `per_page` | integer 1–100, default 15 |
| `page` | page number, default 1 (resolved by the paginator) |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "products": [
      {
        "id": 1,
        "supplier_id": 1,
        "category_id": 1,
        "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
        "name_en": "Plastic Chair",
        "slug": "plastic-chair",
        "sku": "CHAIR-001",
        "brand": "CoSupply",
        "model": "PC-100",
        "description": "Stackable plastic chair.",
        "specification": "Polypropylene, 42cm seat height.",
        "size": "M",
        "color": "Blue",
        "unit": "pcs",
        "package_size": "1",
        "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
        "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
        "status": "PUBLISHED",
        "category": {
          "id": 1,
          "parent_id": null,
          "name_mm": "အီလက်ထရောနစ်",
          "name_en": "Electronics",
          "slug": "electronics",
          "description": "Phones, accessories and home electronics.",
          "image": null,
          "image_url": null,
          "sort_order": 0
        },
        "supplier": {
          "id": 1,
          "shop_name": "Yangon Trading",
          "company_name": "Yangon Trading Co., Ltd.",
          "logo": null,
          "logo_url": null,
          "business_description": "Wholesale electronics supplier.",
          "delivery_area": "Yangon",
          "delivery_time": "1-2 days",
          "verified": true
        },
        "price": {
          "retail_price": 5000,
          "discount_price": null,
          "minimum_order_quantity": 1,
          "price_valid_until": null,
          "last_updated_at": "2026-10-17T05:40:36+00:00"
        },
        "stock": {
          "stock_quantity": 20,
          "stock_status": "IN_STOCK",
          "last_confirmed_at": "2026-10-17T05:40:36+00:00"
        }
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Only `status = PUBLISHED` products are returned, ordered newest first (`created_at` desc, then `id` desc).
- A published product whose stock row reads `OUT_OF_STOCK` is still listed here: browsing is allowed and only cart eligibility is withheld. `stock_status` is an optional narrowing filter, not a visibility rule.
- `price` and `stock` are `null` when no row exists. Only the first (oldest) price row is embedded; all money values are integer MMK.
- Never exposed on this endpoint: `wholesale_price`, `supplier_note`, `created_by_admin_id`, product `created_at`/`updated_at`, category `status`/timestamps, and every supplier contact field (`contact_person`, `phone`, `viber_phone`, `email`, `address`, `city`, `township`, `status`, `created_by_admin_id`).
- The `supplier` object follows the `storefront_supplier_display` master setting (see `GET /api/v1/settings/public`): `CARD` returns the full public supplier object, `NAME` returns only `{id, shop_name}`, and `HIDDEN` omits the `supplier` key entirely (the relation is not loaded).

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `422` | `{"message": "The selected stock status is invalid.", "errors": {"stock_status": ["The selected stock status is invalid."]}}` | Unknown `stock_status`, `category_id`/`supplier_id` not found, `search` over 100 characters, or `per_page` outside 1–100 |

---

## GET /api/v1/products/{productId}

### Task

Task 05 — Public Catalog and Cart.

### Specification

- `specification/RolesPermissions.md` §1 (Guest: product detail), §3 (supplier contact info is exposed only as far as needed)
- `specification/BusinessRequirements.md` §3 (Customer Requirements → Guest Customer), §5 (Product Requirements)
- `specification/LogicFlow.md` §4 (Customer Browsing and Cart)
- `specification/StatusDefinitions.md` §2 (product status), §3 (stock status)

### Method

`GET`

### Path

`/api/v1/products/{productId}` — `{productId}` is the numeric product id, e.g. `/api/v1/products/1`.

### Authentication

None — public endpoint. No token is required.

### Roles

Guest, Customer, Admin.

### Request

No body, no query parameters. `{productId}` is the only input.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "product": {
      "id": 1,
      "supplier_id": 1,
      "category_id": 1,
      "name_mm": "ပလတ်စတစ်ကုတ်အင်္ကျီ",
      "name_en": "Plastic Chair",
      "slug": "plastic-chair",
      "sku": "CHAIR-001",
      "brand": "CoSupply",
      "model": "PC-100",
      "description": "Stackable plastic chair.",
      "specification": "Polypropylene, 42cm seat height.",
      "size": "M",
      "color": "Blue",
      "unit": "pcs",
      "package_size": "1",
      "photo": "products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "photo_url": "http://localhost:8000/storage/products/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
      "status": "PUBLISHED",
      "category": { "id": 1, "parent_id": null, "name_mm": "အီလက်ထရောနစ်", "name_en": "Electronics", "slug": "electronics", "description": "Phones, accessories and home electronics.", "image": null, "image_url": null, "sort_order": 0 },
      "supplier": { "id": 1, "shop_name": "Yangon Trading", "company_name": "Yangon Trading Co., Ltd.", "logo": null, "logo_url": null, "business_description": "Wholesale electronics supplier.", "delivery_area": "Yangon", "delivery_time": "1-2 days", "verified": true },
      "price": { "retail_price": 5000, "discount_price": null, "minimum_order_quantity": 1, "price_valid_until": null, "last_updated_at": "2026-10-17T05:40:36+00:00" },
      "stock": { "stock_quantity": 20, "stock_status": "IN_STOCK", "last_confirmed_at": "2026-10-17T05:40:36+00:00" },
      "variants": [
        {
          "id": 4,
          "name": "Red / M",
          "variant_attributes": { "Color": "Red", "Size": "M" },
          "slug": "plastic-chair-red-m",
          "sku": "CHAIR-RED-M",
          "photo": "products/variants/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
          "photo_url": "http://localhost:8000/storage/products/variants/2wF5hJ8kLq3mNxR7tYv9bC1dE4gH6sZp.jpg",
          "retail_price": 5500,
          "discount_price": null,
          "minimum_order_quantity": 1,
          "price_valid_until": null,
          "last_updated_at": "2026-10-17T05:40:36+00:00",
          "stock_quantity": 8,
          "stock_status": "LOW_STOCK",
          "last_confirmed_at": "2026-10-17T05:40:36+00:00",
          "sort_order": 0
        }
      ]
    }
  }
}
```

Notes:

- The response body is the same shape as one item of `GET /api/v1/products`, plus `variants`.
- `variants` is `null` when the product has no variants. Each variant exposes its own media URL, attributes, display price and stock. When a variant has no photo, `photo_url` falls back to the product photo URL.
- The list endpoint does not embed variants; call the detail endpoint to load them.
- Browsing is not cart eligibility. When `stock.stock_status` is `OUT_OF_STOCK` the client must not offer *Add to cart*; every other stock status — including `SUPPLIER_CONFIRMATION_REQUIRED` — is addable (LogicFlow §4). A product with no `stock` row is addable as well.
- The supplier block carries only `shop_name`, `company_name`, `logo`, `business_description`, `delivery_area`, `delivery_time` and `verified` — no phone/Viber/email/address, per RolesPermissions §3. The `storefront_supplier_display` setting narrows it further: `NAME` returns only `{id, shop_name}`, `HIDDEN` omits the key entirely.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `404` | `{"success": false, "message": "Product not found."}` | Unknown id, non-numeric id, or a product whose status is not `PUBLISHED` (all three are deliberately indistinguishable) |

---

## GET /api/v1/categories

### Task

Task 05 — Public Catalog and Cart.

### Specification

- `specification/RolesPermissions.md` §1 (Guest: home/category navigation)
- `specification/BusinessRequirements.md` §3 (Customer Requirements → Guest Customer)
- `specification/LogicFlow.md` §4 (Customer Browsing and Cart)
- `specification/DatabaseFlow.md` §3 (`categories`), §5 (indexes)
- `specification/StatusDefinitions.md` §1 (`INACTIVE`/`ACTIVE` category status)

### Method

`GET`

### Path

`/api/v1/categories`

### Authentication

None — public endpoint. No token is required.

### Roles

Guest, Customer, Admin.

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `parent_id` | integer, must exist in `categories` — returns the children of that category |
| `search` | string, max 100; matches `name_mm` or `name_en` (LIKE) |
| `per_page` | integer 1–100, default 15 |
| `page` | page number, default 1 (resolved by the paginator) |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "categories": [
      {
        "id": 1,
        "parent_id": null,
        "name_mm": "အီလက်ထရောနစ်",
        "name_en": "Electronics",
        "slug": "electronics",
        "description": "Phones, accessories and home electronics.",
        "image": null,
        "image_url": null,
        "sort_order": 0
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Only `status = ACTIVE` categories are returned, so deactivating a category removes it from the public catalog immediately.
- Ordered by `sort_order`, then `name_en`, then `id`.
- Category `status` and timestamps are not exposed publicly.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `422` | `{"message": "The selected parent id is invalid.", "errors": {"parent_id": ["The selected parent id is invalid."]}}` | `parent_id` not found in `categories`, `search` over 100 characters, or `per_page` outside 1–100 |

---

## GET /api/v1/suppliers

### Task

Task 05 — Public Catalog and Cart.

### Specification

- `specification/RolesPermissions.md` §1 (Guest), §3 (supplier phone/Viber information is shown publicly only as far as it is needed)
- `specification/BusinessRequirements.md` §3 (Customer Requirements → Guest Customer), §4 (Supplier Data Requirements)
- `specification/LogicFlow.md` §4 (Customer Browsing and Cart)
- `specification/DatabaseFlow.md` §3 (`suppliers`), §5 (indexes)
- `specification/StatusDefinitions.md` §1 (supplier status)

### Method

`GET`

### Path

`/api/v1/suppliers`

### Authentication

None — public endpoint. No token is required.

### Roles

Guest, Customer, Admin.

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `search` | string, max 100; matches `shop_name` or `company_name` (LIKE) |
| `per_page` | integer 1–100, default 15 |
| `page` | page number, default 1 (resolved by the paginator) |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "suppliers": [
      {
        "id": 1,
        "shop_name": "Yangon Trading",
        "company_name": "Yangon Trading Co., Ltd.",
        "logo": null,
        "logo_url": null,
        "business_description": "Wholesale electronics supplier.",
        "delivery_area": "Yangon",
        "delivery_time": "1-2 days",
        "verified": true
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Only `status = ACTIVE` suppliers are returned (`INACTIVE` and `SUSPENDED` are excluded).
- Ordered by `shop_name`, then `id`.
- Never exposed: `contact_person`, `phone`, `viber_phone`, `email`, `address`, `city`, `township`, `warranty_policy`, `return_policy`, `status`, `created_by_admin_id`, `created_at`, `updated_at`.
- The `storefront_supplier_display` setting filters this endpoint: `CARD` returns the full public object, `NAME` returns only `{id, shop_name}`, and `HIDDEN` returns an empty list (`meta.total = 0`) so the directory cannot be used to enumerate suppliers.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `422` | `{"message": "The search field must not be greater than 100 characters.", "errors": {"search": ["The search field must not be greater than 100 characters."]}}` | `search` over 100 characters or `per_page` outside 1–100 |

---

## GET /api/v1/settings/public

### Task

Task 05 — Public Catalog and Cart (storefront display preferences).

### Specification

- `specification/ImplementationNotes.md` (master settings screen)
- `specification/RolesPermissions.md` §1 (Guest), §3 (supplier identity is exposed only as far as needed)

### Method

`GET`

### Path

`/api/v1/settings/public`

### Authentication

None — public endpoint. No token is required.

### Roles

Guest, Customer, Admin.

### Request

No parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "settings": {
      "company_address": "Yangon, Myanmar",
      "company_email": "info@cos.local",
      "company_name": "CoSupply",
      "company_phone": "09-000000000",
      "storefront_supplier_display": "CARD"
    }
  }
}
```

Notes:

- Only settings rows with `is_public = true` are returned, as a typed key → value map (booleans, integers and strings are cast by `value_type`).
- `storefront_supplier_display` is `CARD`, `NAME` or `HIDDEN` and controls how supplier identity appears on the public catalog, product detail and supplier directory. Admin endpoints always return full supplier data regardless of this setting.
- Internal operational settings (`quotation_*`, `payment_method`, `order_number_prefix`, …) are never included; read those from `GET /api/v1/admin/settings` with an admin token.

### Error responses

None — the endpoint always answers `200 OK`.

---

## GET /api/v1/customer/profile

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/RolesPermissions.md` §2 (Customer)
- `specification/LogicFlow.md` §5 (Quotation Request)
- `specification/DatabaseFlow.md` §3 (`customers`)

### Method

`GET`

### Path

`/api/v1/customer/profile`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own profile only).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "customer": {
      "id": 12,
      "name": "Aung Aung",
      "company_name": "Aung Trading Co., Ltd.",
      "email": "aung@example.com",
      "phone": "09123456789",
      "customer_type": "business",
      "status": "ACTIVE",
      "created_at": "2026-10-18T09:15:00+00:00"
    }
  }
}
```

Notes:

- The password hash is never exposed.
- `email` is the login identifier and must stay present and unique; `phone` is the contact identifier and is read-only here.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |

---

## PUT /api/v1/customer/profile

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/RolesPermissions.md` §2 (Customer)
- `specification/DatabaseFlow.md` §3 (`customers`)

### Method

`PUT`

### Path

`/api/v1/customer/profile`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own profile only).

### Request

| Field | Rules |
| --- | --- |
| `name` | required, string, max 255 |
| `company_name` | nullable, string, max 255 |
| `email` | nullable, valid email, max 255, unique on `customers.email` (own email allowed) |

`phone`, `customer_type` and `status` are server-managed and are silently ignored if sent.

```json
{
  "name": "Aung Aung",
  "company_name": "Aung Trading Co., Ltd.",
  "email": "aung@example.com"
}
```

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "customer": {
      "id": 12,
      "name": "Aung Aung",
      "company_name": "Aung Trading Co., Ltd.",
      "email": "aung@example.com",
      "phone": "09123456789",
      "customer_type": "business",
      "status": "ACTIVE",
      "created_at": "2026-10-18T09:15:00+00:00"
    }
  },
  "message": "Profile updated successfully."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `422` | `{"message": "The email has already been taken.", "errors": {"email": ["The email has already been taken."]}}` | Validation failure |

---

## GET /api/v1/customer/addresses

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/DatabaseFlow.md` §3 (`customer_addresses`)
- `specification/LogicFlow.md` §5 (delivery address selection)

### Method

`GET`

### Path

`/api/v1/customer/addresses`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own address book only).

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `page` | integer, min 1, default 1 |
| `per_page` | integer 1–100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "addresses": [
      {
        "id": 4,
        "customer_id": 12,
        "contact_name": "Kyaw Kyaw",
        "phone": "0987654321",
        "city": "Yangon",
        "township": "Bahan",
        "ward": "9",
        "street": "University Avenue",
        "building_no": "No. 45",
        "landmark": "Opposite the park",
        "full_address": "No. 45, University Avenue, 9 Ward, Bahan, Yangon",
        "is_default": true,
        "created_at": "2026-10-18T10:00:00+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Ordered by `is_default` descending, then `id` descending.
- Only the authenticated customer's rows are returned.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `422` | `{"message": "The per page field must not be greater than 100.", "errors": {"per_page": ["The per page field must not be greater than 100."]}}` | Pagination outside the allowed range |

---

## POST /api/v1/customer/addresses

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/DatabaseFlow.md` §3 (`customer_addresses`)
- `specification/LogicFlow.md` §5 (delivery address selection)

### Method

`POST`

### Path

`/api/v1/customer/addresses`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (creates a row in their own address book).

### Request

| Field | Rules |
| --- | --- |
| `contact_name` | required, string, max 255 |
| `phone` | required, string, max 50 |
| `city` | required, string, max 100 |
| `township` | required, string, max 100 |
| `ward` | nullable, string, max 100 |
| `street` | nullable, string, max 255 |
| `building_no` | nullable, string, max 100 |
| `landmark` | nullable, string, max 255 |
| `full_address` | required, string, max 2000 |
| `is_default` | nullable, boolean |

```json
{
  "contact_name": "Kyaw Kyaw",
  "phone": "0987654321",
  "city": "Yangon",
  "township": "Bahan",
  "ward": "9",
  "street": "University Avenue",
  "building_no": "No. 45",
  "landmark": "Opposite the park",
  "full_address": "No. 45, University Avenue, 9 Ward, Bahan, Yangon",
  "is_default": false
}
```

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "address": {
      "id": 4,
      "customer_id": 12,
      "contact_name": "Kyaw Kyaw",
      "phone": "0987654321",
      "city": "Yangon",
      "township": "Bahan",
      "ward": "9",
      "street": "University Avenue",
      "building_no": "No. 45",
      "landmark": "Opposite the park",
      "full_address": "No. 45, University Avenue, 9 Ward, Bahan, Yangon",
      "is_default": true,
      "created_at": "2026-10-18T10:00:00+00:00"
    }
  },
  "message": "Address created successfully."
}
```

Notes:

- The first address for a customer becomes the default automatically, even when `is_default` is `false` or omitted.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `422` | `{"message": "The township field is required.", "errors": {"township": ["The township field is required."]}}` | Validation failure |

---

## GET /api/v1/customer/addresses/{address}

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/DatabaseFlow.md` §3 (`customer_addresses`)

### Method

`GET`

### Path

`/api/v1/customer/addresses/{address}`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own address only).

### Request

No body, no query parameters. `{address}` is the address id.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "address": {
      "id": 4,
      "customer_id": 12,
      "contact_name": "Kyaw Kyaw",
      "phone": "0987654321",
      "city": "Yangon",
      "township": "Bahan",
      "ward": "9",
      "street": "University Avenue",
      "building_no": "No. 45",
      "landmark": "Opposite the park",
      "full_address": "No. 45, University Avenue, 9 Ward, Bahan, Yangon",
      "is_default": true,
      "created_at": "2026-10-18T10:00:00+00:00"
    }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `404` | `{"success": false, "message": "Address not found."}` | Unknown id, or the address belongs to another customer |

---

## PUT /api/v1/customer/addresses/{address}

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/DatabaseFlow.md` §3 (`customer_addresses`)

### Method

`PUT`

### Path

`/api/v1/customer/addresses/{address}`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own address only).

### Request

The payload replaces the address and uses the same rules as `POST /api/v1/customer/addresses`.

| Field | Rules |
| --- | --- |
| `contact_name` | required, string, max 255 |
| `phone` | required, string, max 50 |
| `city` | required, string, max 100 |
| `township` | required, string, max 100 |
| `ward` | nullable, string, max 100 |
| `street` | nullable, string, max 255 |
| `building_no` | nullable, string, max 100 |
| `landmark` | nullable, string, max 255 |
| `full_address` | required, string, max 2000 |
| `is_default` | nullable, boolean |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "address": {
      "id": 4,
      "customer_id": 12,
      "contact_name": "Kyaw Kyaw",
      "phone": "0987654321",
      "city": "Yangon",
      "township": "Bahan",
      "ward": "9",
      "street": "University Avenue",
      "building_no": "No. 45",
      "landmark": "Opposite the park",
      "full_address": "No. 45, University Avenue, 9 Ward, Bahan, Yangon",
      "is_default": true,
      "created_at": "2026-10-18T10:00:00+00:00"
    }
  },
  "message": "Address updated successfully."
}
```

Notes:

- Setting `is_default` to `true` demotes the previous default address in the same transaction.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `404` | `{"success": false, "message": "Address not found."}` | Unknown id, or the address belongs to another customer |
| `422` | `{"message": "The township field is required.", "errors": {"township": ["The township field is required."]}}` | Validation failure |

---

## DELETE /api/v1/customer/addresses/{address}

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/DatabaseFlow.md` §3 (`customer_addresses`)

### Method

`DELETE`

### Path

`/api/v1/customer/addresses/{address}`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own address only).

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": null,
  "message": "Address deleted successfully."
}
```

Notes:

- Deleting the default address promotes the newest remaining address to default.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `404` | `{"success": false, "message": "Address not found."}` | Unknown id, or the address belongs to another customer |

---

## GET /api/v1/customer/quotation-requests

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/LogicFlow.md` §5 (Quotation Request)
- `specification/DatabaseFlow.md` §3 (`quotation_requests`)
- `specification/RolesPermissions.md` §2 (Customer)

### Method

`GET`

### Path

`/api/v1/customer/quotation-requests`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer (own requests only).

### Request

Query parameters (all optional):

| Parameter | Rules |
| --- | --- |
| `page` | integer, min 1, default 1 |
| `per_page` | integer 1–100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_requests": [
      {
        "id": 31,
        "quotation_number": "QT-2026-0031",
        "status": "NEW",
        "customer_name": "Aung Aung",
        "phone": "09123456789",
        "city": "Yangon",
        "township": "Hlaing",
        "item_count": 2,
        "created_at": "2026-10-18T10:30:00+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "last_page": 1
    }
  }
}
```

Notes:

- Ordered by `id` descending (newest first).
- Only the authenticated customer's requests are returned.
- `current_quotation` is `null` until Admin sends a version; otherwise it carries `id`, `version`, `status`, `is_current`, `total_amount`, `valid_until` and decision timestamps.
- `current_quotation_id`, `current_version`, `current_status`, `valid_until` and `is_expired` are additive flattened copies of the current version, so list UIs can render version markers without unpacking `current_quotation`.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `422` | `{"message": "The per page field must not be greater than 100.", "errors": {"per_page": ["The per page field must not be greater than 100."]}}` | Pagination outside the allowed range |

---

## POST /api/v1/customer/quotation-requests/import/matches

### Task

Task 18 — Excel / CSV Request Imports.

### Method / Path

`POST /api/v1/customer/quotation-requests/import/matches`

### Authentication

Required. Customer token.

### Request

`rows` is required, an array of 1–500 parsed file rows. `product_name` and
`sku` are nullable; SKU is optional because customers may not know it.

```json
{
  "rows": [
    { "row_number": 2, "product_name": "Steel bar 12mm", "sku": null },
    { "row_number": 3, "product_name": "Cement", "sku": "CEM-001" }
  ]
}
```

### Success response

`200 OK`

Each result has `match_status` (`matched`, `possible`, `ambiguous` or
`unmatched`), an optional exact `matched_product`, and up to three
`suggested_products`. This endpoint does not create a request or import.

```json
{
  "success": true,
  "data": {
    "matches": [
      {
        "row_number": 2,
        "match_status": "possible",
        "matched_product_id": null,
        "matched_product_name": null,
        "matched_product": null,
        "suggested_products": [
          { "id": 5, "name": "Steel bar 12 mm", "sku": "STL-12", "unit": "pcs" }
        ]
      }
    ]
  }
}
```

---

## POST /api/v1/customer/quotation-requests

### Task

Task 06 — Customer Quotation Request.

### Specification

- `specification/LogicFlow.md` §5 (Quotation Request)
- `specification/DatabaseFlow.md` §3 (`quotation_requests`, `quotation_items`)
- `specification/MoneyAndValidationRules.md` §5 (quotation request validation)
- `specification/RolesPermissions.md` §2 (Customer)

### Method

`POST`

### Path

`/api/v1/customer/quotation-requests`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Roles

Customer. The owner is always the authenticated customer; a body-supplied `customer_id` is ignored.

### Request

| Field | Rules |
| --- | --- |
| `items` | required, array, min 1, max 100 |
| `items.*.product_id` | nullable, integer, exists on `products.id`, must be `PUBLISHED`; required for a catalog line |
| `items.*.product_name` | nullable, string, max 255; required for a free-text line (item not in the catalog) |
| `items.*.unit` | nullable, string, max 50; free-text line unit |
| `items.*.sku` | nullable, string, max 100; free-text reference |
| `items.*.specification` | nullable, string, max 2000; free-text note |
| `items.*.variant_id` | nullable, integer, exists on `product_variants.id`, must belong to the selected product; the variant must not be `OUT_OF_STOCK` |
| `items.*.quantity` | required, integer, min 1, at least the selected product/variant `minimum_order_quantity` (catalog lines only) |
| `name` | required, string, max 255 |
| `phone` | required, string, max 50 |
| `company_name` | nullable, string, max 255 |
| `email` | nullable, valid email, max 255 |
| `city` | required, string, max 100 |
| `township` | nullable, string, max 100 |
| `delivery_address` | required, string, max 2000 |
| `landmark` | nullable, string, max 255 |
| `required_delivery_date` | nullable, date, today or later |
| `customer_note` | nullable, string, max 2000 |
| `import` | nullable, array; reference data from the customer Excel/CSV page |
| `import.file_name` | required with `import`, string, max 255 |
| `import.file_type` | required with `import`, `xlsx` or `csv` |
| `import.rows` | required with `import`, array, 1�?"500 rows |
| `import.rows.*.row_number` | required, integer, min 1 |
| `import.rows.*.product_name` | nullable, string, max 255 |
| `import.rows.*.sku` | nullable, string, max 100; optional exact-match hint |
| `import.rows.*.quantity` | nullable, integer; the server re-validates and marks invalid rows `skipped` |
| `import.rows.*.unit` | nullable, string, max 50 |

Each line is either a catalog product (`product_id`) or a free-text manual line (`product_id = null` plus `product_name`). The same product may appear once per variant; an exact `product_id + variant_id` pair may not repeat. Per-item failures are keyed as `items.{index}.product_id`, `items.{index}.product_name`, `items.{index}.variant_id` or `items.{index}.quantity`.

When `import` is present the request stores `intake_channel = excel`, the source file name, the parsed row count and `unmatched_item_count`. Catalog products/variants and manual lines from the customer's order list may be included alongside the file rows; they are submitted as normal `items` separately from the file. The file itself is parsed in the browser and never uploaded. Import rows are reference data; `quotation_items` remains the request source of truth.

The server also stores advisory catalog matches for each import row:
`match_status` is `matched`, `possible`, `ambiguous` or `unmatched`; exact
matches store `matched_product_id` / `matched_product_name`; possible and
ambiguous rows store `suggested_products`. These suggestions never change the
request item: it remains a manual line until an Admin adds a catalog line in
the quotation version builder.

```json
{
  "items": [
    { "product_id": 15, "variant_id": 4, "quantity": 3 }
  ],
  "name": "Aung Aung",
  "phone": "09123456789",
  "company_name": "Aung Trading Co., Ltd.",
  "email": "aung@example.com",
  "city": "Yangon",
  "township": "Hlaing",
  "delivery_address": "No. 123, Main Road, Hlaing Township",
  "landmark": "Near Thingaha Hotel",
  "required_delivery_date": "2026-10-28",
  "customer_note": "Please include bulk pricing where applicable."
}
```

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "quotation_request": {
      "id": 31,
      "quotation_number": "QT-2026-0031",
      "customer_id": 12,
      "customer_name": "Aung Aung",
      "company_name": "Aung Trading Co., Ltd.",
      "phone": "09123456789",
      "email": "aung@example.com",
      "delivery_address": "No. 123, Main Road, Hlaing Township",
      "city": "Yangon",
      "township": "Hlaing",
      "landmark": "Near Thingaha Hotel",
      "required_delivery_date": "2026-10-28",
      "customer_note": "Please include bulk pricing where applicable.",
      "status": "NEW",
      "items": [
        {
          "product_id": 15,
          "product_name_snapshot": "Plastic Chair",
          "specification_snapshot": "Blue, 45 cm",
          "quantity": 3,
          "display_price": 9000,
          "stock_status": "IN_STOCK"
        }
      ]
    }
  },
  "message": "Quotation request submitted successfully."
}
```

Notes:

- The quotation number follows `{prefix}-YYYY-####`; the prefix comes from the `quotation_number_prefix` master setting (default `QT`).
- Product name, specification, supplier, display price and stock status are snapshotted at submission time and never refreshed afterwards.
- When `variant_id` is supplied, the variant's attributes are appended to `specification_snapshot` (for example `Variant: Color: red, shirt: Blue`), and `display_price` / `stock_status` come from the variant instead of the product.
- `display_price` is the discount price when it is a real discount, otherwise the retail price; it may be `null` when the product or variant has no price row.
- The request and all item snapshots are persisted in one transaction.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `422` | `{"message": "The items field is required.", "errors": {"items": ["The items field is required."]}}` | Validation failure; nothing is persisted |
| `422` | `{"message": "The selected product is not available for quotation requests.", "errors": {"items.0.product_id": ["The selected product is not available for quotation requests."]}}` | Product unpublished or out of stock |

---

## Task 08 Customer Quotation View and Actions — shared shapes

All endpoints below require an active Customer token (`auth:sanctum` + `customer` ability). Identity always comes from the bearer token; there is no customer id in any path or body, and no token/OTP/email-link quotation access.

Quotation version statuses:

`DRAFT`, `SENT`, `VIEWED`, `CHANGE_REQUESTED`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `SUPERSEDED`, `CANCELLED`.

Customer decision rules (server-enforced):

- The quotation must belong to the authenticated customer; a foreign id answers `404`, never `403`.
- Only the current version (`is_current = true`) in `SENT` or `VIEWED` can be accepted, rejected or changed.
- A version is expired when today's date is after `valid_until` (the validity date is inclusive). Expired versions are moved to `EXPIRED` and cannot be accepted.
- The first open of a sent version moves it to `VIEWED`, moves the request to `CUSTOMER_REVIEWING`, and appends one `VIEWED` row to `quotation_actions`. Repeat opens are idempotent.
- `CHANGE_REQUESTED` requires a customer note of 5–2000 characters or at least one added catalogue item.
- Task 08 settles quotation/request statuses only. Order creation from an accepted version is Task 09.

Customer decision envelope (`accept`, `reject`, `request-change`):

```json
{
  "success": true,
  "data": {
    "quotation": {
      "id": 77,
      "quotation_request_id": 31,
      "quotation_number": "QT-2026-0031",
      "version": 2,
      "status": "ACCEPTED",
      "is_current": true,
      "subtotal": 25000,
      "discount": 1000,
      "delivery_fee": 500,
      "service_fee_percentage": 5,
      "service_fee": 1250,
      "total_amount": 25750,
      "payment_method": "CASH_ON_DELIVERY",
      "payment_terms": "Full payment on delivery (COD).",
      "valid_until": "2026-10-30",
      "admin_note": "Supplier confirms delivery within five days.",
      "sent_at": "2026-10-23T08:00:00+00:00",
      "viewed_at": "2026-10-23T09:00:00+00:00",
      "accepted_at": "2026-10-23T10:00:00+00:00",
      "rejected_at": null,
      "items": [
        {
          "id": 1,
          "product_id": 15,
          "product_name_snapshot": "Plastic Chair",
          "sku_snapshot": "SKU-0001-AA",
          "quantity": 5,
          "unit_price": 5000,
          "discount": 0,
          "line_total": 25000,
          "delivery_date": "2026-10-29",
          "warranty_note": "One year",
          "supplier": { "id": 3, "shop_name": "Yangon Office Supply" }
        }
      ]
    },
    "quotation_request": { "id": 31, "status": "ACCEPTED" }
  },
  "message": "Quotation accepted successfully."
}
```

---

## GET /api/v1/customer/quotation-requests/{quotationRequest}

### Task

Task 08 — Customer Quotation View and Actions.

### Specification

- `specification/LogicFlow.md` §8 (Customer Reviews Quotation)
- `specification/StatusDefinitions.md` §4, §5, §6 (request, version and action statuses)
- `specification/RolesPermissions.md` §2 (Customer owns their own quotation)

### Method

`GET`

### Path

`/api/v1/customer/quotation-requests/{quotationRequest}`

`{quotationRequest}` is the quotation request id shown in `GET /customer/quotation-requests`.

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Request

No body, no query parameters.

This read is also the customer's `VIEWED` action. When the current version is `SENT` and not expired, the response already reflects `VIEWED` and `CUSTOMER_REVIEWING`, and `actions` includes the new `VIEWED` row.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_request": {
      "id": 31,
      "quotation_number": "QT-2026-0031",
      "status": "CUSTOMER_REVIEWING",
      "customer_name": "Aung Aung",
      "company_name": "Aung Trading Co., Ltd.",
      "phone": "09123456789",
      "email": "aung@example.com",
      "delivery_address": "No. 123, Main Road, Hlaing Township",
      "city": "Yangon",
      "township": "Hlaing",
      "landmark": "Near Thingaha Hotel",
      "required_delivery_date": "2026-10-28",
      "customer_note": "Please include bulk pricing where applicable.",
      "created_at": "2026-10-18T10:30:00+00:00",
      "items": [
        {
          "product_id": 15,
          "product_name_snapshot": "Plastic Chair",
          "specification_snapshot": "Blue, 45 cm",
          "quantity": 3,
          "display_price": 9000,
          "stock_status": "IN_STOCK"
        }
      ],
      "current_quotation": {
        "id": 77,
        "version": 2,
        "status": "VIEWED",
        "is_current": true,
        "total_amount": 25750,
        "valid_until": "2026-10-30",
        "items": []
      },
      "quotation_history": [
        {
          "id": 77,
          "version": 2,
          "status": "VIEWED",
          "is_current": true,
          "total_amount": 25750,
          "valid_until": "2026-10-30",
          "sent_at": "2026-10-23T08:00:00+00:00"
        },
        {
          "id": 70,
          "version": 1,
          "status": "SUPERSEDED",
          "is_current": false,
          "total_amount": 29000,
          "valid_until": "2026-10-20",
          "sent_at": "2026-10-15T08:00:00+00:00"
        }
      ],
      "actions": [
        {
          "id": 9,
          "action": "VIEWED",
          "customer_note": null,
          "created_at": "2026-10-23T09:00:00+00:00"
        }
      ],
      "can_accept": true,
      "can_reject": true,
      "can_request_change": true,
      "is_expired": false
    }
  }
}
```

`current_quotation` is `null` while Admin is still preparing the first version. `quotation_history` is newest version first. `actions` contains the customer's actions for the current version only.

Additional additive fields:

- `current_quotation_id` — the current version id (or `null`).
- `order` — the order created when the current version was accepted (`id`, `order_number`, `order_status`, `payment_status`, `delivery_status`, `total_amount`, `created_at`), or `null`.
- `versions` — every version visible to the customer, newest first, with the customer version shape (`discount_amount`, `cod_terms`, `delivery_date`, item snapshots and per-version `actions`). Each version also carries `pdf_available` (`true` when Admin has generated a PDF for it, otherwise `false`) so the UI only offers the download it can serve. Version items also include the linked product's optional `photo` / `photo_url` for display; the line snapshot itself stays immutable.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"success": false, "message": "Unauthenticated."}` | Missing, invalid or expired bearer token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Admin token or token without the `customer` ability |
| `404` | `{"success": false, "message": "Quotation request not found."}` | Unknown id, another customer's request, or a malformed id |

---

## POST /api/v1/customer/quotation-requests/{quotationRequest}/view

### Task

Task 08 — Customer Quotation View and Actions.

### Method

`POST`

### Path

`/api/v1/customer/quotation-requests/{quotationRequest}/view`

### Authentication

Required. `auth:sanctum` bearer token with the `customer` ability.

### Request

No body. The endpoint is an explicit alias of the `GET` above: it records the idempotent `VIEWED` action (when applicable) and returns the identical `quotation_request` payload.

### Success response

`200 OK` — same body as `GET /api/v1/customer/quotation-requests/{quotationRequest}`.

### Error responses

Same as `GET /api/v1/customer/quotation-requests/{quotationRequest}`.

---

## POST /api/v1/customer/quotations/{quotation}/accept

### Task

Task 08 — Customer Quotation View and Actions.

### Specification

- `specification/LogicFlow.md` §8 (Customer Reviews Quotation), §9 (Convert Accepted Quotation to Order)
- `specification/StatusDefinitions.md` §4, §5, §6

### Method

`POST`

### Path

`/api/v1/customer/quotations/{quotation}/accept`

`{quotation}` is the quotation **version** id (`current_quotation.id` / `quotation_history[].id`).

### Authentication

Required. Customer token.

### Request

No body is required. Any body fields are ignored.

### Success response

`200 OK` with the shared customer decision envelope (`quotation.status = ACCEPTED`, request `ACCEPTED`, `accepted_at` set, one `ACCEPTED` action row).

Task 09 extends this response with the order created in the same transaction:

```json
{
  "success": true,
  "data": {
    "quotation": { "id": 77, "status": "ACCEPTED", "...": "..." },
    "quotation_request": { "id": 42, "status": "ACCEPTED" },
    "order": {
      "id": 8,
      "order_number": "ORD-2026-000008",
      "order_status": "SUPPLIER_CONFIRMATION_REQUIRED",
      "payment_method": "CASH_ON_DELIVERY",
      "payment_status": "NOT_PAID",
      "delivery_status": "NOT_ASSIGNED",
      "total_amount": 25750
    }
  }
}
```

The order, immutable items, delivery, COD payment and initial status history are written in the same database transaction as the quotation acceptance. If any step fails, the whole acceptance is rolled back and the response is `500`; no partial order/payment/delivery rows remain. A repeated accept is rejected with `422` and never creates a second order.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-customer token |
| `404` | `{"success": false, "message": "Quotation not found."}` | Unknown id or another customer's quotation |
| `422` | `{"message": "Only the current quotation version can be acted on.", "errors": {"quotation": ["Only the current quotation version can be acted on."]}}` | Superseded/non-current version, already accepted/rejected, change already requested, or expiry |
| `422` | `{"message": "This quotation expired on 2026-10-20 and can no longer be accepted.", "errors": {"quotation": ["..."]}}` | `valid_until` has passed; the version and request are moved to `EXPIRED` |

---

## POST /api/v1/customer/quotations/{quotation}/reject

### Task

Task 08 — Customer Quotation View and Actions.

### Method

`POST`

### Path

`/api/v1/customer/quotations/{quotation}/reject` (quotation version id)

### Authentication

Required. Customer token.

### Request

```json
{
  "customer_note": "The price is above our budget."
}
```

| Field | Rules |
| --- | --- |
| `customer_note` | optional string, max 2000 |

The note is stored on the `REJECTED` action row and trimmed; an empty note is stored as `null`.

### Success response

`200 OK` with the shared customer decision envelope (`quotation.status = REJECTED`, request `REJECTED`, `rejected_at` set).

### Error responses

Same authorization/ownership rules and 422 state rules as `accept`.

---

## POST /api/v1/customer/quotations/{quotation}/request-change

### Task

Task 08 — Customer Quotation View and Actions.

### Method

`POST`

### Path

`/api/v1/customer/quotations/{quotation}/request-change` (quotation version id)

### Authentication

Required. Customer token.

### Request

```json
{
  "customer_note": "Please reduce the delivery fee and confirm the warranty.",
  "items": [
    { "product_id": 12, "quantity": 3 }
  ]
}
```

| Field | Rules |
| --- | --- |
| `customer_note` | optional when `items` is non-empty; required otherwise. String, 5–2000 characters |
| `items` | optional array, at most 50 lines |
| `items.*.product_id` | required integer, existing product id |
| `items.*.quantity` | required integer, at least 1 |

Server-side item rules: the product must be `PUBLISHED` and not `OUT_OF_STOCK`, the quantity must reach the product's minimum order quantity, and the same product may not appear twice in one payload. A product already on the request has its quantity increased by the submitted amount instead of creating a second line; the original snapshot fields (name, specification, display price) are kept. New lines are snapshotted from the current catalogue values.

### Success response

`200 OK` with the shared customer decision envelope. The version and request move to `CHANGE_REQUESTED`; the note (plus a generated list of added items, if any) is stored on a `REQUESTED_CHANGE` action row. Added lines extend the request's item list, so the admin's next quotation version draft pre-fills with them. Admin can then return the request to `PREPARING_QUOTATION` and send a new version.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-customer token |
| `404` | `{"success": false, "message": "Quotation not found."}` | Unknown id or another customer's quotation |
| `422` | `{"message": "The customer note field is required.", "errors": {"customer_note": ["The customer note field is required."]}}` | No note and no items, or a note shorter than 5 characters |
| `422` | `{"message": "...", "errors": {"items.0.quantity": ["The quantity must be at least 5 for the selected product."]}}` | Item below its minimum order quantity |
| `422` | `{"message": "...", "errors": {"items.0.product_id": ["The selected product is out of stock."]}}` | Item not published, out of stock, or unknown |
| `422` | Shared state error | Non-current, superseded, expired, accepted or already-rejected quotation |

---

## GET /api/v1/customer/quotations/{quotation}/pdf/download

### Task

Task 07 / 08 — the customer's copy of the Final Quotation PDF.

### Method

`GET`

### Path

`/api/v1/customer/quotations/{quotation}/pdf/download` (quotation version id)

### Authentication

Required. Customer token. The version must belong to a request owned by the caller; a foreign or unknown id answers `404`, never `403`, so ids cannot be probed.

### Request

No body.

### Success response

`200 OK` with `Content-Type: application/pdf` and a `Content-Disposition: attachment` header carrying the generated file name (`QT-YYYY-####-v#.pdf`). The body is the binary PDF.

The newest PDF generated for the version is served. PDFs are produced by Admin when a version is sent, so this route never generates one and never writes a `quotation_pdfs` row.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-customer token |
| `404` | `{"success": false, "message": "Quotation not found."}` | Unknown id or another customer's quotation |
| `404` | `{"success": false, "message": "This quotation PDF is not available yet."}` | No generated PDF exists for the version, or the stored file is a legacy blank placeholder |

---

## Task 07 Admin Quotation Workflow — shared shapes

All endpoints below require an active Admin token (`auth:sanctum` + `admin` ability). Money values are integer MMK. The server calculates `line_total`, `subtotal`, `service_fee` and `total_amount`; client-supplied totals are ignored.

Quotation request statuses:

`NEW`, `CONTACTING_SUPPLIER`, `SUPPLIER_RESPONSE_PENDING`, `PREPARING_QUOTATION`, `QUOTATION_SENT`, `CUSTOMER_REVIEWING`, `CHANGE_REQUESTED`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `CANCELLED`.

Quotation version statuses:

`DRAFT`, `SENT`, `VIEWED`, `CHANGE_REQUESTED`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `SUPERSEDED`, `CANCELLED`.

Shared Admin request summary shape:

```json
{
  "id": 31,
  "quotation_number": "QT-2026-0031",
  "customer_id": 12,
  "customer_name": "Aung Aung",
  "company_name": "Aung Trading Co., Ltd.",
  "phone": "09123456789",
  "email": "aung@example.com",
  "city": "Yangon",
  "township": "Hlaing",
  "status": "NEW",
  "item_count": 2,
  "assigned_admin": { "id": 4, "name": "Daw Admin" },
  "required_delivery_date": "2026-10-28",
  "created_at": "2026-10-20T10:00:00+00:00"
}
```

Shared quotation version shape:

```json
{
  "id": 71,
  "quotation_request_id": 31,
  "quotation_number": "QT-2026-0031",
  "version": 1,
  "status": "DRAFT",
  "is_current": false,
  "subtotal": 270000,
  "discount": 0,
  "delivery_fee": 5000,
  "service_fee_percentage": 5,
  "service_fee": 13500,
  "total_amount": 288500,
  "payment_method": "CASH_ON_DELIVERY",
  "payment_terms": "Full payment on delivery (COD).",
  "valid_until": "2026-10-27",
  "admin_note": "Prices confirmed with supplier.",
  "sent_at": null,
  "viewed_at": null,
  "accepted_at": null,
  "rejected_at": null,
  "created_at": "2026-10-20T11:00:00+00:00",
  "created_by_admin": { "id": 4, "name": "Daw Admin" },
  "items": [
    {
      "id": 201,
      "product_id": 15,
      "supplier_id": 3,
      "product_name_snapshot": "Plastic Chair",
      "sku_snapshot": "CHAIR-001",
      "specification_snapshot": "Blue, 45 cm",
      "quantity": 3,
      "unit_price": 90000,
      "discount": 0,
      "line_total": 270000,
      "delivery_date": "2026-10-25",
      "warranty_note": "6 months",
      "supplier_note": "Confirmed stock",
      "supplier": { "id": 3, "shop_name": "Yangon Trading" }
    }
  ],
  "pdfs": [
    {
      "id": 41,
      "file_name": "QT-2026-0031-v1.pdf",
      "generated_at": "2026-10-20T11:01:00+00:00",
      "download_url": "/admin/quotations/71/pdf/download",
      "generated_by_admin": { "id": 4, "name": "Daw Admin" }
    }
  ],
  "email_logs": [
    {
      "id": 11,
      "recipient_email": "aung@example.com",
      "email_type": "QUOTATION_SENT",
      "subject": "Quotation QT-2026-0031 version 1",
      "status": "SENT",
      "sent_at": "2026-10-20T11:01:02+00:00",
      "error_message": null,
      "created_at": "2026-10-20T11:01:02+00:00"
    }
  ]
}
```

---

## GET /api/v1/admin/admins

### Task

Task 07 — Admin Quotation Workflow, Service Fee, and PDF Builder.

### Method / Path

`GET /api/v1/admin/admins`

### Authentication

Required. Admin token.

### Request

No body, no query parameters.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "admins": [
      { "id": 4, "name": "Daw Admin", "email": "admin@example.com", "role": "admin" }
    ]
  }
}
```

Only active Admins are returned, ordered by name. Used to populate assignment controls.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Non-admin token |

---

## GET /api/v1/admin/quotation-requests

### Task

Task 07 — Admin Quotation Workflow.

### Method / Path

`GET /api/v1/admin/quotation-requests`

### Authentication

Required. Admin token.

### Request

Optional query parameters:

| Parameter | Rules | Description |
| --- | --- | --- |
| `status` | one of the request statuses | Exact status filter |
| `intake` | `cart`, `manual`, `excel` or `admin` | Exact intake-channel filter; `excel` powers the Excel uploads page |
| `needs_review` | boolean | Only requests with `unmatched_item_count > 0` (Excel catalog review) |
| `assigned_admin_id` | existing Admin id | Requests assigned to that Admin |
| `unassigned` | boolean (`1`, `0`, `true`, `false`) | Only unassigned requests |
| `search` | string, max 100 | Matches number, customer, company, phone, email or source file name |
| `per_page` | integer, 1–100, default 15 | Page size |
| `page` | integer | Page number |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_requests": [
      {
        "id": 31,
        "quotation_number": "QT-2026-0031",
        "customer_id": 12,
        "customer_name": "Aung Aung",
        "company_name": "Aung Trading Co., Ltd.",
        "phone": "09123456789",
        "email": "aung@example.com",
        "city": "Yangon",
        "township": "Hlaing",
        "status": "NEW",
        "intake_channel": "excel",
        "source_file_name": "requirements.xlsx",
        "import_row_count": 5,
        "unmatched_item_count": 2,
        "item_count": 2,
        "assigned_admin": null,
        "required_delivery_date": "2026-10-28",
        "created_at": "2026-10-20T10:00:00+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "last_page": 1,
      "per_page": 15,
      "total": 1
    },
    "statuses": ["NEW", "CONTACTING_SUPPLIER", "SUPPLIER_RESPONSE_PENDING", "PREPARING_QUOTATION", "QUOTATION_SENT", "CUSTOMER_REVIEWING", "CHANGE_REQUESTED", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED"],
    "service_fee_default_percentage": 5
  }
}
```

Notes:

- Newest requests are returned first.
- The list does not load request items, supplier groups, communications or quotation versions.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Non-admin token |
| `422` | Laravel validation shape | Invalid filter value |

---

## GET /api/v1/admin/quotation-requests/{quotationRequest}

### Task

Task 07 — Admin Quotation Workflow.

### Method / Path

`GET /api/v1/admin/quotation-requests/{quotationRequest}`

### Authentication

Required. Admin token.

### Request

No body.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_request": {
      "id": 31,
      "quotation_number": "QT-2026-0031",
      "customer_id": 12,
      "customer_name": "Aung Aung",
      "company_name": "Aung Trading Co., Ltd.",
      "phone": "09123456789",
      "email": "aung@example.com",
      "delivery_address": "No. 123, Main Road, Hlaing Township",
      "city": "Yangon",
      "township": "Hlaing",
      "landmark": "Near Thingaha Hotel",
      "required_delivery_date": "2026-10-28",
      "customer_note": "Please include bulk pricing where applicable.",
      "status": "PREPARING_QUOTATION",
      "source": "customer",
      "can_edit_items": false,
      "created_by_admin": null,
      "item_count": 2,
      "assigned_admin": { "id": 4, "name": "Daw Admin" },
      "created_at": "2026-10-20T10:00:00+00:00",
      "updated_at": "2026-10-20T11:00:00+00:00",
      "items": [
        {
          "id": 501,
          "product_id": 15,
          "supplier_id": 3,
          "product_name_snapshot": "Plastic Chair",
          "specification_snapshot": "Blue, 45 cm",
          "quantity": 3,
          "display_price": 9000,
          "stock_status": "IN_STOCK",
          "is_manual": false,
          "sku": "CHAIR-001",
          "unit": "pcs",
          "supplier": { "id": 3, "shop_name": "Yangon Trading" }
        }
      ],
      "suppliers": [
        {
          "supplier": {
            "id": 3,
            "shop_name": "Yangon Trading",
            "contact_person": "U Tun",
            "phone": "09-111-222-333",
            "viber_phone": "09-111-222-333",
            "email": "supplier@example.com",
            "delivery_time": "3–5 days",
            "warranty_policy": "6 months"
          },
          "items": [],
          "communications": []
        }
      ],
      "communications": [],
      "quotations": [],
      "current_quotation": null
    },
    "service_fee_default_percentage": 5,
    "quotation_validity_days": 7,
    "default_delivery_fee": 5000,
    "admins": [
      { "id": 4, "name": "Daw Admin", "email": "admin@example.com", "role": "admin" }
    ]
  }
}
```

Notes:

- Request items are immutable snapshots from the customer submission. Requests with `source = "admin"` may still be edited until they reach a terminal status (`can_edit_items = true`).
- Manual lines (`is_manual = true`, `product_id = null`) have no supplier and are not included in `suppliers[]`.
- `suppliers[].items` contains the same item objects grouped by supplier.
- Communications are append-only and newest first.
- Quotation versions are newest version first; `current_quotation` is the current sent version when one exists.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Non-admin token |
| `404` | `{"message": "No query results for model [App\\Models\\QuotationRequest] 31"}` | Unknown request id |

---

## GET /api/v1/admin/quotation-requests/{quotationRequest}/import

### Task

Task 18 — Excel / CSV Request Imports.

### Method / Path

`GET /api/v1/admin/quotation-requests/{quotationRequest}/import`

### Authentication

Required. Admin token.

### Success response

`200 OK`

Returns the import summary and every parsed row, including skipped rows. When
the row data has been deleted, `import` is `null` and
`import_data_deleted` is `true`; the request's retained file name and row
count are still returned.

```json
{
  "success": true,
  "data": {
    "import": {
      "id": 8,
      "quotation_request_id": 31,
      "file_name": "requirements.xlsx",
      "file_type": "xlsx",
      "parsed_row_count": 12,
      "accepted_row_count": 10,
      "skipped_row_count": 2,
      "created_at": "2026-12-06T10:00:00+00:00",
      "rows": [
        {
          "id": 41,
          "row_number": 2,
          "product_name": "Cement",
          "sku": "CEM-001",
          "quantity": 50,
          "unit": "bag",
          "status": "accepted",
          "match_status": "matched",
          "matched_product_id": 5,
          "matched_product_name": "Cement",
          "suggested_products": [],
          "error_message": null
        }
      ]
    },
    "import_data_deleted": false,
    "file_name": "requirements.xlsx",
    "import_row_count": 12
  }
}
```

Each row includes the optional customer SKU and catalog-match reference fields.
`matched` rows have a `matched_product`; `possible` and `ambiguous` rows carry
`suggested_products`; all rows remain manual request items until an Admin adds
a catalog line in the version builder.

`404` is returned when the request did not come from an Excel/CSV upload.

---

## DELETE /api/v1/admin/quotation-requests/{quotationRequest}/import

### Task

Task 18 — Excel / CSV Request Imports.

### Method / Path

`DELETE /api/v1/admin/quotation-requests/{quotationRequest}/import`

### Authentication

Required. `super_admin` only.

### Rules

- The request status must be `ACCEPTED`.
- The import record and all of its rows are hard-deleted.
- The request keeps `intake_channel = excel`, `source_file_name` and
  `import_row_count`.
- The deletion is written to the audit log as
  `quotation_request.import_deleted`.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": null,
  "message": "Excel/CSV import data deleted."
}
```

### Error responses

| Status | Cause |
| --- | --- |
| `403` | The admin is not a super admin |
| `404` | The import data was already deleted |
| `409` | The request has not reached `ACCEPTED` |

---

## POST /api/v1/admin/quotation-requests

### Task

Task 15 — Admin-created Quotation Request.

### Method / Path

`POST /api/v1/admin/quotation-requests`

### Authentication

Required. Admin token.

### Request

Compile a quotation request for a registered customer from a list the
customer supplied outside the cart (Viber, phone, paper). Each item is either
a catalog product (`product_id`) or a free-text manual line (`product_name`).

| Field | Rules | Description |
| --- | --- | --- |
| `customer_id` | required, existing active customer | Request owner |
| `name` | required, string, max 255 | Contact snapshot |
| `phone` | required, phone format | Contact snapshot |
| `company_name` | nullable, string, max 255 | Contact snapshot |
| `email` | nullable, email, max 255 | Contact snapshot |
| `city` | required, string, max 100 | Delivery snapshot |
| `township` | nullable, string, max 100 | Delivery snapshot |
| `delivery_address` | required, string, max 2000 | Delivery snapshot |
| `landmark` | nullable, string, max 255 | Delivery snapshot |
| `required_delivery_date` | nullable, date, today or later | Requested delivery |
| `customer_note` | nullable, string, max 2000 | Note from the customer list |
| `items` | required, array, 1–200 | Catalog and/or manual lines |
| `items.*.kind` | nullable, `catalog` or `manual` | Informational |
| `items.*.product_id` | nullable, existing product | Required for a catalog line |
| `items.*.product_name` | nullable, string, max 255 | Required for a manual line |
| `items.*.quantity` | required, integer, min 1 | |
| `items.*.unit` | nullable, string, max 50 | Manual line unit |
| `items.*.sku` | nullable, string, max 100 | Manual line reference |
| `items.*.specification` | nullable, string, max 2000 | Manual line note |
| `items.*.supplier_id` | nullable, existing supplier | Optional manual-line supplier |
| `items.*.display_price` | nullable, integer, min 0 | Indicative price (MMK) |

```json
{
  "customer_id": 12,
  "name": "Aung Aung",
  "phone": "09123456789",
  "company_name": "Aung Trading Co., Ltd.",
  "email": "aung@example.com",
  "city": "Yangon",
  "township": "Hlaing",
  "delivery_address": "No. 123, Main Road",
  "landmark": "Near Thingaha Hotel",
  "required_delivery_date": "2026-10-28",
  "customer_note": "Compiled from the customer Viber list.",
  "items": [
    { "kind": "catalog", "product_id": 15, "quantity": 4 },
    { "kind": "manual", "product_name": "Custom steel bracket", "quantity": 2, "unit": "pcs", "display_price": 5000 }
  ]
}
```

### Success response

`201 Created` — the same detail shape as `GET /api/v1/admin/quotation-requests/{quotationRequest}`.
The request has `status = "NEW"`, `source = "admin"`, `created_by_admin`,
and immutable item snapshots. Supplying the same catalog product twice is
rejected with `422`.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Admin access required."}` | Non-admin token |
| `422` | Laravel validation shape | Invalid customer or item line |

---

## POST /api/v1/admin/quotation-requests/{quotationRequest}/items

Append one line to an **admin-authored** request. The service rejects a
customer-submitted request (`source = "customer"`) and any request already in
`ACCEPTED`, `REJECTED`, or `CANCELLED` with `422`.

Request fields match one element of the `items` array above (without the
`items.` prefix). Success: `201` with `data.item`.

## PATCH /api/v1/admin/quotation-requests/{quotationRequest}/items/{item}

Edit one line on an admin-authored request. Every field is optional; send only
what changed (`quantity`, `display_price`, and for manual lines
`product_name`, `unit`, `sku`, `supplier_id`). Sending `product_id = null`
converts a catalog line to a manual line (a `product_name` is then required).

Success: `200` with `data.item`. Every change is written to the audit log.

## DELETE /api/v1/admin/quotation-requests/{quotationRequest}/items/{item}

Remove one line from an admin-authored request. The removed snapshot is
preserved in the audit log. Success: `200`.

## PATCH /api/v1/admin/quotation-requests/{quotationRequest}/items/{item}/supplier

Attach or clear the supplier routing on a **manual** request line. Works on
admin-authored requests and customer-submitted requests with manual lines; it
never changes the customer's item name, quantity or price.

```json
{ "supplier_id": 3 }
```

`supplier_id` may be `null`. Catalog lines answer `422` (their supplier comes
from the product). Success: `200` with `data.item`; audited as
`quotation_request.item_supplier_updated`.

---

## PATCH /api/v1/admin/quotation-requests/{quotationRequest}/assignment

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`Content-Type: application/json`

```json
{ "assigned_admin_id": 4 }
```

Send `null` to unassign:

```json
{ "assigned_admin_id": null }
```

`assigned_admin_id` must reference an existing Admin.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_request": {
      "id": 31,
      "quotation_number": "QT-2026-0031",
      "status": "NEW",
      "assigned_admin": { "id": 4, "name": "Daw Admin" }
    }
  },
  "message": "Quotation request assignment updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Laravel validation shape | Unknown Admin id |
| `404` | Not found | Unknown request id |

---

## PATCH /api/v1/admin/quotation-requests/{quotationRequest}/status

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`Content-Type: application/json`

```json
{ "status": "CONTACTING_SUPPLIER" }
```

Only transitions allowed by the quotation-request status graph are accepted. For example `NEW → CONTACTING_SUPPLIER`, `CONTACTING_SUPPLIER → PREPARING_QUOTATION`, and `QUOTATION_SENT → CUSTOMER_REVIEWING`. Sending a quotation version also moves the request to `QUOTATION_SENT` automatically.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation_request": {
      "id": 31,
      "quotation_number": "QT-2026-0031",
      "status": "CONTACTING_SUPPLIER",
      "assigned_admin": { "id": 4, "name": "Daw Admin" }
    }
  },
  "message": "Quotation request status updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `409` | `{"success": false, "message": "Invalid status transition for [quotation_request]: [NEW] -> [ACCEPTED]."}` | Transition not allowed |
| `422` | Laravel validation shape | Unknown status value |
| `404` | Not found | Unknown request id |

---

## POST /api/v1/admin/quotation-requests/{quotationRequest}/communications

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`Content-Type: multipart/form-data`

| Field | Rules |
| --- | --- |
| `supplier_id` | required, existing supplier that owns at least one request item |
| `contact_method` | required: `VIBER`, `PHONE`, `EMAIL`, `TELEGRAM`, `OTHER` |
| `message_text` | nullable, string, max 5000 |
| `supplier_response` | nullable, string, max 5000 |
| `contacted_at` | nullable, date, defaults to now |
| `responded_at` | nullable, date, after/equal `contacted_at`; defaults to now when a response is present |
| `attachment` | nullable file: PDF, JPG, JPEG, PNG, WebP, max 5 MB |

The response text can record confirmed price, stock, delivery and warranty details. The log is append-only.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "communication": {
      "id": 88,
      "supplier_id": 3,
      "contact_method": "VIBER",
      "message_text": "Can you confirm 3 chairs and delivery date?",
      "supplier_response": "Confirmed 3 pcs at 90,000 MMK each; delivery in 5 days.",
      "attachment_path": "supplier-communications/31/quote.pdf",
      "attachment_url": "/admin/files/supplier-communications/31/quote.pdf",
      "contacted_at": "2026-10-20T11:00:00+00:00",
      "responded_at": "2026-10-20T11:05:00+00:00",
      "created_at": "2026-10-20T11:05:00+00:00",
      "admin": { "id": 4, "name": "Daw Admin" }
    },
    "request_status": "CONTACTING_SUPPLIER"
  },
  "message": "Supplier communication logged."
}
```

Status effect:

- A response present moves the request toward `CONTACTING_SUPPLIER`.
- No response moves it toward `SUPPLIER_RESPONSE_PENDING`.
- The movement follows valid transition paths; no history row is updated.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Laravel validation shape | Supplier not in request, unsupported file or invalid dates |
| `404` | Not found | Unknown request id |

---

## POST /api/v1/admin/quotation-requests/{quotationRequest}/communications/bulk

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`Content-Type: multipart/form-data`

| Field | Rules |
| --- | --- |
| `supplier_ids` | optional array, at least 1 item; each id must be a supplier with an item in this request. Omit to log every supplier in the request |
| `contact_method` | required: `VIBER`, `PHONE`, `EMAIL`, `TELEGRAM`, `OTHER` |
| `message_text` | required, string, max 5000 |
| `contacted_at` | nullable, date, defaults to now |
| `attachment` | nullable file: PDF, JPG, JPEG, PNG, WebP, max 5 MB |

One append-only row is written per selected supplier with the same method, message and contact time. The attachment is stored once and every row references the same private path, so a broadcast note does not leave a duplicate file per supplier. This endpoint records no supplier response; per-supplier responses stay on the single-supplier endpoint.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "communications": [
      {
        "id": 88,
        "supplier_id": 3,
        "contact_method": "VIBER",
        "message_text": "Please confirm stock and the delivery date.",
        "supplier_response": null,
        "attachment_path": "supplier-communications/31/list.pdf",
        "attachment_url": "/admin/files/supplier-communications/31/list.pdf",
        "contacted_at": "2026-10-20T11:00:00+00:00",
        "responded_at": null,
        "created_at": "2026-10-20T11:00:00+00:00",
        "admin": { "id": 4, "name": "Daw Admin" }
      }
    ],
    "request_status": "SUPPLIER_RESPONSE_PENDING"
  },
  "message": "Supplier communication logged for the selected suppliers."
}
```

Status effect:

- A broadcast entry carries no response, so the request moves toward `SUPPLIER_RESPONSE_PENDING`, the same rule as a single no-response entry.
- The movement follows valid transition paths; an already closed request keeps its status.
- One `supplier_communication.created` audit row is written per supplier.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Laravel not-found shape | Unknown request id |
| `422` | Laravel validation shape | Missing message or method, empty `supplier_ids`, a supplier without an item in this request, unsupported file or invalid date |

---

## POST /api/v1/admin/quotation-requests/{quotationRequest}/quotations

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`Content-Type: application/json`

```json
{
  "items": [
    {
      "product_id": 15,
      "quantity": 3,
      "unit_price": 90000,
      "discount": 0,
      "delivery_date": "2026-10-25",
      "warranty_note": "6 months",
      "supplier_note": "Confirmed stock"
    },
    {
      "product_id": null,
      "product_name": "Custom steel bracket",
      "unit": "pcs",
      "quantity": 2,
      "unit_price": 7500,
      "discount": 0
    }
  ],
  "discount": 0,
  "delivery_fee": 5000,
  "service_fee_percentage": 5,
  "payment_method": "CASH_ON_DELIVERY",
  "payment_terms": "Full payment on delivery (COD).",
  "valid_until": "2026-10-27",
  "admin_note": "Prices confirmed with supplier."
}
```

Rules:

- `items` required, min 1. Each line is either a catalog product (`product_id` must exist and be unique in the payload) or a manual line (`product_id = null` plus `product_name`, optional `unit`/`sku`/`supplier_id`).
- `quantity` and `unit_price` required integers; `quantity` min 1, `unit_price` min 0.
- `discount` per line and at quotation level nullable integers, min 0; line discount cannot exceed `quantity × unit_price`.
- `service_fee_percentage` nullable integer 0–100; when omitted/`null` the current Master Setting default is used.
- `valid_until` nullable date, today or later; defaults to today + `quotation_validity_days`.
- `payment_method` may only be `CASH_ON_DELIVERY`.
- `payment_terms` nullable max 1000; defaults to COD terms.

Server formula:

```text
line_total = quantity × unit_price − line_discount
subtotal = sum(line_total)
service_fee = round(subtotal × service_fee_percentage / 100)
total_amount = subtotal − discount + delivery_fee + service_fee
```

The new version starts as `DRAFT`, is not current, and snapshots product name, SKU, specification and supplier from the server data. Manual lines keep the supplied name/unit/SKU and have no product or supplier.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "quotation": {
      "id": 71,
      "quotation_request_id": 31,
      "quotation_number": "QT-2026-0031",
      "version": 1,
      "status": "DRAFT",
      "is_current": false,
      "subtotal": 270000,
      "service_fee_percentage": 5,
      "service_fee": 13500,
      "total_amount": 288500,
      "items": [],
      "pdfs": [],
      "email_logs": []
    }
  },
  "message": "Quotation draft created."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Laravel validation shape | Invalid item, fee, date or discount |
| `422` | `{"message": "A new version cannot be created for a closed request.", "errors": {"quotation_request": ["A new version cannot be created for a closed request."]}}` | Request is accepted, rejected or cancelled |
| `404` | Not found | Unknown request id |

---

## GET /api/v1/admin/quotations/{quotation}

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Method / Path

`GET /api/v1/admin/quotations/{quotation}`

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation": { "...": "quotation version shape, including items, pdfs and email_logs" }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown quotation version id |

---

## PUT /api/v1/admin/quotations/{quotation}

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

Same body and validation as `POST /api/v1/admin/quotation-requests/{quotationRequest}/quotations`.

Only a `DRAFT` version can be updated. Sent, accepted, superseded and historical versions are immutable.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation": { "...": "updated quotation version shape" }
  },
  "message": "Quotation draft updated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Laravel validation shape | Invalid details or version is not a draft |
| `404` | Not found | Unknown quotation version id |

---

## POST /api/v1/admin/quotations/{quotation}/send

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

No body.

Send one `DRAFT` version. The operation:

1. Validates the draft and moves it to `SENT`.
2. Marks previously current versions `SUPERSEDED` and clears their `is_current`.
3. Sets this version `is_current=true` and `sent_at=now()`.
4. Generates an immutable version-specific PDF.
5. Moves the request to `QUOTATION_SENT`.
6. Emails the customer and records the attempt.

Email failure does not roll back the sent quotation/PDF. The response still succeeds and the email log has `status: "FAILED"`.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "quotation": { "...": "sent quotation version shape", "status": "SENT", "is_current": true },
    "email": {
      "id": 11,
      "recipient_email": "aung@example.com",
      "email_type": "QUOTATION_SENT",
      "status": "SENT",
      "sent_at": "2026-10-20T11:01:02+00:00",
      "error_message": null
    }
  },
  "message": "Quotation sent."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation/envelope error | Version is not a draft or request cannot be quoted |
| `409` | Status transition error | Request path cannot reach `QUOTATION_SENT` |
| `404` | Not found | Unknown quotation version id |

---

## POST /api/v1/admin/quotations/{quotation}/resend

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

No body.

Resends the quotation email for any non-draft sent version and appends a new email-log attempt. Email failure is recorded as `FAILED` without changing version status.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "email": {
      "id": 12,
      "recipient_email": "aung@example.com",
      "email_type": "QUOTATION_SENT",
      "status": "FAILED",
      "sent_at": null,
      "error_message": "Connection could not be established.",
      "created_at": "2026-10-20T12:00:00+00:00"
    }
  },
  "message": "Quotation email resent."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation/envelope error | Version is a draft or customer email is missing |
| `404` | Not found | Unknown quotation version id |

---

## POST /api/v1/admin/quotations/{quotation}/pdf

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

No body.

Generates another immutable PDF for the version. Old PDF records/files are never overwritten.

### Success response

`201 Created`

```json
{
  "success": true,
  "data": {
    "pdf": {
      "id": 42,
      "file_name": "QT-2026-0031-v1-20261020-120000.pdf",
      "generated_at": "2026-10-20T12:00:00+00:00",
      "download_url": "/admin/quotations/71/pdf/download",
      "generated_by_admin": { "id": 4, "name": "Daw Admin" }
    }
  },
  "message": "Quotation PDF generated."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown quotation version id |

---

## GET /api/v1/admin/quotations/{quotation}/pdf/download

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

No body.

Downloads the newest PDF for the version. If no PDF exists (or the stored file is missing), a new PDF is generated first.

### Success response

`200 OK` with `Content-Type: application/pdf` and a `Content-Disposition: attachment` header. The body is the binary PDF.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown quotation version id |

---

## GET /api/v1/admin/files/{path}

### Task

Task 07 — Admin Quotation Workflow.

### Authentication

Required. Admin token.

### Request

`{path}` is the private relative path returned as `attachment_path` on a supplier communication (for example `supplier-communications/31/quote.pdf`). It must resolve inside the `local` private disk.

### Success response

`200 OK` with the stored file as a download.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | `{"success": false, "message": "File not found."}` | Missing or unsafe path |

---

# Task 09 — Transactional Order Conversion and Supplier Confirmation

An order exists only after a customer accepts the current valid quotation version. Its header, item lines, delivery and COD payment records are frozen snapshots; later catalog or quotation changes never alter them. `GET /customer/orders*` is customer-scoped, while `/admin/orders*` requires an admin token and drives the supplier-confirmation workflow.

## Shared order shape

`order` summary objects (list rows and the nested accept response) contain:

```json
{
  "id": 8,
  "order_number": "ORD-2026-000008",
  "quotation_id": 77,
  "quotation_request_id": 42,
  "customer_id": 3,
  "customer_name": "Daw Hla",
  "company_name": "Hla Trading",
  "phone": "09-770-100-200",
  "email": "daw.hla@example.com",
  "delivery_address": "No. 12, Merchant St",
  "city": "Yangon",
  "township": "Bahan",
  "landmark": "Near Bogyoke Market",
  "subtotal": 25000,
  "discount": 1000,
  "delivery_fee": 500,
  "service_fee_percentage": 5,
  "service_fee": 1250,
  "total_amount": 25750,
  "payment_method": "CASH_ON_DELIVERY",
  "payment_status": "NOT_PAID",
  "order_status": "SUPPLIER_CONFIRMATION_REQUIRED",
  "delivery_status": "NOT_ASSIGNED",
  "customer_note": null,
  "item_count": 1,
  "created_at": "2026-10-23T09:00:00+00:00",
  "updated_at": "2026-10-23T09:00:00+00:00"
}
```

A detail response adds:

- `items[]` — immutable lines copied from `quotation_version_items` (`product_name_snapshot`, `sku_snapshot`, `specification_snapshot`, `quantity`, `unit_price`, `discount`, `line_total`, optional `supplier { id, shop_name }`).
- `delivery` — the single full-delivery record (`delivery_status`, address/contact snapshot, `delivery_fee`, `estimated_delivery_date`, tracking fields).
- `cash_payment` — the COD record (`receipt_number`, `amount_due`, `amount_collected`, `amount_remaining`, `status`, `receipt_available`). `receipt_available` is `true` once the receipt PDF can be downloaded; private file paths are never returned.
- `status_histories[]` — append-only `old_status → new_status` rows with `changed_by_type` (`SYSTEM`/`ADMIN`), `changed_by_id`, `note`, `created_at`.
- `quotation` — source version (`quotation_number`, `version`, `status`, `accepted_at`, `valid_until`).
- `suppliers[]` — **admin only**: supplier lines grouped for Viber confirmation, each with `supplier` contact fields (`shop_name`, `contact_person`, `phone`, `viber_phone`, `email`, `delivery_time`, `warranty_policy`) and the `items` they cover. Always `[]` for customer responses.

Money values are integer MMK and are never recalculated from current prices.

---

## GET /api/v1/customer/orders

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Method / Path

`GET /api/v1/customer/orders`

### Authentication

Required. Customer token.

### Request query

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | no | Default `1` |
| `per_page` | integer | no | 1–100, default `15` |
| `status` | enum | no | One of the order statuses below |

Order statuses: `SUPPLIER_CONFIRMATION_REQUIRED`, `ORDER_CONFIRMED`, `PREPARING`, `READY_TO_SHIP`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COMPLETED`, `SUPPLIER_UNAVAILABLE`, `DELIVERY_FAILED`, `RETURNED`, `CANCELLED`.

### Success response

`200 OK`, newest first, scoped to the authenticated customer:

```json
{
  "success": true,
  "data": {
    "orders": [ { "...": "order summary" } ],
    "meta": { "current_page": 1, "per_page": 15, "total": 1, "last_page": 1 },
    "statuses": ["SUPPLIER_CONFIRMATION_REQUIRED", "ORDER_CONFIRMED", "..."]
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Customer access required."}` | Non-customer token |
| `422` | Validation errors keyed `status` | Unknown status value |

---

## GET /api/v1/customer/orders/{order}

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Method / Path

`GET /api/v1/customer/orders/{order}`

### Authentication

Required. Customer token.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": { "order": { "...": "order summary + detail fields", "suppliers": [] } }
}
```

`{order}` must belong to the authenticated customer. Supplier contact groups are never included on this endpoint.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-customer token |
| `404` | `{"success": false, "message": "Order not found."}` | Unknown id or another customer's order |

---

## GET /api/v1/admin/orders

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Method / Path

`GET /api/v1/admin/orders`

### Authentication

Required. Admin token.

### Request query

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | no | Default `1` |
| `per_page` | integer | no | 1–100, default `15` |
| `status` | enum | no | Order status |
| `payment_status` | enum | no | `NOT_PAID`, `CASH_COLLECTION_PENDING`, `CASH_COLLECTED`, `PAYMENT_CONFIRMED`, `PAYMENT_FAILED`, `CUSTOMER_REFUSED_TO_PAY` |
| `search` | string | no | Max 100 chars; matches order number, customer name, company, phone or email |

### Success response

`200 OK`, newest first:

```json
{
  "success": true,
  "data": {
    "orders": [ { "...": "order summary" } ],
    "meta": { "current_page": 1, "per_page": 15, "total": 1, "last_page": 1 },
    "statuses": ["SUPPLIER_CONFIRMATION_REQUIRED", "ORDER_CONFIRMED", "..."],
    "payment_statuses": ["NOT_PAID", "CASH_COLLECTION_PENDING", "..."]
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation errors keyed `status` / `payment_status` | Unknown enum value |

---

## GET /api/v1/admin/orders/{order}

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Method / Path

`GET /api/v1/admin/orders/{order}`

### Authentication

Required. Admin token.

### Success response

`200 OK` with the full detail fields above, including the admin-only `suppliers[]` groups used to contact suppliers over Viber.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |

---

## POST /api/v1/admin/orders/{order}/supplier-confirmation

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Specification

- `specification/LogicFlow.md` §10 (Supplier Confirmation by Admin)
- `specification/StatusDefinitions.md` §10 (Order status transitions)

### Method / Path

`POST /api/v1/admin/orders/{order}/supplier-confirmation`

### Authentication

Required. Admin token.

### Request

```json
{
  "result": "CONFIRMED",
  "note": "Supplier confirmed stock and delivery date over Viber."
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `result` | enum | yes | `CONFIRMED` or `UNAVAILABLE` |
| `note` | string | conditional | 3–2000 chars; required when `result = UNAVAILABLE`, optional for `CONFIRMED` |

### Behaviour

- `CONFIRMED` moves the order `SUPPLIER_CONFIRMATION_REQUIRED → ORDER_CONFIRMED → PREPARING` in one transaction and writes **two** `ADMIN` history rows.
- `UNAVAILABLE` moves `SUPPLIER_CONFIRMATION_REQUIRED → SUPPLIER_UNAVAILABLE` (terminal) and writes one `ADMIN` history row.
- Every action writes an `audit_logs` row (`ORDER_SUPPLIER_CONFIRMED` / `ORDER_SUPPLIER_UNAVAILABLE`) with the admin id and IP.
- Only an order currently in `SUPPLIER_CONFIRMATION_REQUIRED` can be confirmed or marked unavailable. Repeated calls return `422`.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Supplier confirmation recorded.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | Validation errors keyed `result` / `note` | Unknown result or missing unavailable reason |
| `422` | `{"message": "Only an order waiting for supplier confirmation can be confirmed.", "errors": {"order": ["..."]}}` | Order is already confirmed, unavailable, or otherwise past supplier confirmation |

---

## POST /api/v1/admin/orders/{order}/cancel

### Task

Task 09 — Transactional Order Conversion and Supplier Confirmation.

### Specification

- `specification/StatusDefinitions.md` §10 (Order status transitions)

### Method / Path

`POST /api/v1/admin/orders/{order}/cancel`

### Authentication

Required. Admin token.

### Request

```json
{ "note": "Customer requested cancellation before dispatch." }
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | string | yes | 3–2000 chars; stored on the status history row and shown to the customer |

### Behaviour

Cancellation is allowed only from `SUPPLIER_CONFIRMATION_REQUIRED`, `ORDER_CONFIRMED`, `PREPARING`, `READY_TO_SHIP` or `DELIVERY_FAILED`. Terminal, delivered and in-transit orders are rejected. The action writes one `ADMIN` history row and an `ORDER_CANCELLED` audit row.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Order cancelled.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | Validation errors keyed `note` | Missing or too-short reason |
| `422` | `{"message": "An order in DELIVERED cannot be cancelled.", "errors": {"order": ["..."]}}` | Current status does not allow cancellation |

---

# Task 10 — Delivery, Full COD Collection and Receipts

Task 10 adds the full-delivery workflow, full COD collection, payment verification and private receipt downloads. Partial delivery and partial payment are rejected throughout. Money values are integer MMK.

### Delivery and payment status flow

```text
Order:    PREPARING → READY_TO_SHIP → OUT_FOR_DELIVERY → DELIVERED → COMPLETED
Delivery: PREPARING → OUT_FOR_DELIVERY → DELIVERED
Payment:  NOT_PAID → CASH_COLLECTION_PENDING → CASH_COLLECTED → PAYMENT_CONFIRMED
```

- Dispatching an order (`OUT_FOR_DELIVERY`) also moves the COD record from `NOT_PAID` to `CASH_COLLECTION_PENDING`.
- A failed delivery keeps the payment `CASH_COLLECTION_PENDING` so re-delivery can collect it.
- Returning an order turns an uncollected (`NOT_PAID` / `CASH_COLLECTION_PENDING`) payment into `PAYMENT_FAILED`.
- A customer refusal records `CUSTOMER_REFUSED_TO_PAY` plus a delivery outcome (`DELIVERY_FAILED` or `RETURNED`).
- Payment confirmation requires order and delivery `DELIVERED`, full collection (`amount_collected = amount_due`, `amount_remaining = 0`) and a receipt number, then moves the payment to `PAYMENT_CONFIRMED` and the order to `COMPLETED`.

Every order status change writes an append-only `order_status_histories` row and an `audit_logs` row. Delivery and payment status changes are included in the audit entry.

---

## POST /api/v1/admin/orders/{order}/delivery-status

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- `specification/LogicFlow.md` §11 (Delivery flow)
- `specification/StatusDefinitions.md` §10 (Order and delivery transitions)

### Method / Path

`POST /api/v1/admin/orders/{order}/delivery-status`

### Authentication

Required. Admin token.

### Request

```json
{
  "status": "OUT_FOR_DELIVERY",
  "note": "Handed to Royal Express for full delivery.",
  "delivery_partner": "Royal Express",
  "tracking_number": "TRK-9012",
  "estimated_delivery_date": "2026-10-30"
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | string | yes | One of `PREPARING`, `READY_TO_SHIP`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNED` |
| `note` | string | for failure/return | 3–2000 chars; required when status is `DELIVERY_FAILED` or `RETURNED` |
| `delivery_partner` | string | no | Max 255 chars; stored on the delivery record |
| `tracking_number` | string | no | Max 100 chars |
| `estimated_delivery_date` | date | no | `YYYY-MM-DD` |
| `received_by` | string | for delivery | Required when status is `DELIVERED`; max 255 chars |

### Behaviour

- `PREPARING` starts delivery preparation when the order is `ORDER_CONFIRMED` or already `PREPARING`.
- `READY_TO_SHIP` accepts `PREPARING` and `DELIVERY_FAILED` (re-delivery) orders, keeps the delivery at `PREPARING`, and emails the customer that the order is ready to ship.
- `OUT_FOR_DELIVERY` requires `READY_TO_SHIP`, sets `shipped_at` when empty, moves the payment to `CASH_COLLECTION_PENDING`, and emails the customer that the order is on its way.
- `DELIVERED` requires both order and delivery `OUT_FOR_DELIVERY`, sets `delivered_at` and `received_by`, and keeps the cash pending.
- `DELIVERY_FAILED` requires an in-transit order and keeps the payment pending for a retry.
- `RETURNED` accepts `OUT_FOR_DELIVERY`, `DELIVERY_FAILED` or `DELIVERED`; any uncollected payment becomes `PAYMENT_FAILED`.
- The delivery record and `orders.delivery_status` always mirror each other.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Delivery status updated.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | Validation errors keyed `status` / `note` / `received_by` | Unsupported target or missing required note/receiver |
| `422` | `{"message": "...", "errors": {"order": ["..."]}}` | Current order or delivery status does not allow the step |

---

## POST /api/v1/admin/orders/{order}/cash-collection

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- `specification/LogicFlow.md` §12 (Cash collection flow)
- `specification/MoneyAndValidationRules.md` §4 (COD full-payment rules)

### Method / Path

`POST /api/v1/admin/orders/{order}/cash-collection`

### Authentication

Required. Admin token.

### Request

```json
{
  "amount_collected": 25750,
  "received_by": "Daw Mya",
  "receipt_number": "RCP-2026-000008",
  "note": "Cash counted twice at the door."
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `amount_collected` | integer | yes | Must equal `amount_due`; partial payment is rejected |
| `received_by` | string | yes | Admin or receiver who counted the cash; 2–255 chars |
| `receipt_number` | string | no | Max 100 chars, unique across payments; defaults to the pre-generated receipt number |
| `collected_at` | date-time | no | Defaults to now |
| `note` | string | no | Max 2000 chars |

### Behaviour

- Cash can only be collected when the order **and** delivery are `DELIVERED`.
- The payment must be in `NOT_PAID` or `CASH_COLLECTION_PENDING`; previously collected/confirmed/refused payments are rejected.
- `amount_collected` must exactly equal `amount_due`; `amount_remaining` becomes `0` and the status becomes `CASH_COLLECTED`.
- A non-empty receipt number is required. The pre-generated `RCP-YYYY-######` number is used when no replacement is supplied.
- The private receipt PDF is generated immediately under `receipts/...` on the local disk and its path is stored in `cash_payments.receipt_file_path`. The path is never exposed in API responses.
- The action writes a `CASH_COLLECTED` audit row with the amount, receipt number and receiver.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Cash collection recorded.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | Validation errors keyed `amount_collected` / `received_by` / `receipt_number` | Missing/invalid fields, duplicate receipt number or partial amount |
| `422` | `{"message": "Cash can only be collected after the full order is delivered.", "errors": {"order": ["..."]}}` | Order/delivery not delivered |
| `422` | `{"message": "The cash for this order has already been collected.", "errors": {"payment": ["..."]}}` | Payment already collected or confirmed |

---

## POST /api/v1/admin/orders/{order}/payment-confirmation

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- `specification/LogicFlow.md` §12
- `specification/MoneyAndValidationRules.md` §4

### Method / Path

`POST /api/v1/admin/orders/{order}/payment-confirmation`

### Authentication

Required. Admin token.

### Request

```json
{ "note": "Cash counted and verified against the receipt." }
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | string | no | 3–2000 chars; stored on the `DELIVERED → COMPLETED` history row |

### Behaviour

Requires order and delivery `DELIVERED`, payment `CASH_COLLECTED`, `amount_collected = amount_due`, `amount_remaining = 0` and a receipt number. The payment becomes `PAYMENT_CONFIRMED`, the order becomes `COMPLETED`, and one `ADMIN` history row plus a `CASH_PAYMENT_CONFIRMED` audit row are written. The receipt is regenerated if the private file is missing.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Payment confirmed and order completed.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | `{"message": "...", "errors": {"payment": ["..."]}}` | Payment not collected, partial, or missing a receipt number |
| `422` | `{"message": "...", "errors": {"order": ["..."]}}` | Order is not delivered in full |

---

## POST /api/v1/admin/orders/{order}/customer-refused-payment

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- `specification/MoneyAndValidationRules.md` §4 (refusal must record payment status, delivery outcome, responsible admin/receiver and note)

### Method / Path

`POST /api/v1/admin/orders/{order}/customer-refused-payment`

### Authentication

Required. Admin token.

### Request

```json
{
  "delivery_outcome": "DELIVERY_FAILED",
  "responsible_person": "Ko Aung",
  "note": "Customer refused to pay the full COD amount at the door."
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `delivery_outcome` | string | yes | `DELIVERY_FAILED` or `RETURNED` |
| `responsible_person` | string | yes | Admin or receiver who handled the refusal; 2–255 chars |
| `note` | string | yes | 3–2000 chars; also appended to the payment note |

### Behaviour

Only allowed while the order and delivery are `OUT_FOR_DELIVERY` and the payment is `NOT_PAID` / `CASH_COLLECTION_PENDING`. The payment becomes `CUSTOMER_REFUSED_TO_PAY`; the delivery and order move to the chosen outcome. The order history note records the outcome, responsible person and reason. A `CUSTOMER_REFUSED_PAYMENT` audit row is written.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Customer payment refusal recorded.",
  "data": { "order": { "...": "full order detail" } }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | Validation errors keyed `delivery_outcome` / `responsible_person` / `note` | Missing or invalid fields |
| `422` | `{"message": "...", "errors": {"order": ["..."]}}` | Order is not out for delivery |
| `422` | `{"message": "...", "errors": {"payment": ["..."]}}` | Cash already collected or payment not pending |

---

## GET /api/v1/admin/orders/{order}/receipt/download

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- Receipt/proof files are private and authorization-protected.

### Method / Path

`GET /api/v1/admin/orders/{order}/receipt/download`

### Authentication

Required. Admin token.

### Behaviour

Streams the private receipt PDF as `application/pdf` with an attachment filename of `RCP-YYYY-######.pdf`. A receipt exists only after cash has been collected (`CASH_COLLECTED` or `PAYMENT_CONFIRMED`); earlier requests answer `404`. The file is regenerated if the stored private file is missing. No private path appears in any JSON response.

### Success response

`200 OK` — binary PDF stream.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | `{"success": false, "message": "Receipt not found."}` | Unknown order or cash not collected yet |

---

## GET /api/v1/customer/orders/{order}/receipt/download

### Task

Task 10 — Delivery, Full COD Collection and Receipts.

### Specification

- Customer can only view their own delivery/receipt records.

### Method / Path

`GET /api/v1/customer/orders/{order}/receipt/download`

### Authentication

Required. Customer token.

### Behaviour

Same private receipt stream as the admin route, but the order must belong to the authenticated customer. A foreign order id answers `404` so ids cannot be probed. The receipt must already be available (`CASH_COLLECTED` / `PAYMENT_CONFIRMED`).

### Success response

`200 OK` — binary PDF stream.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing or non-customer token |
| `404` | `{"success": false, "message": "Order not found."}` | Order belongs to another customer or does not exist |
| `404` | `{"success": false, "message": "Receipt not found."}` | Cash has not been collected yet |

---

## POST /api/v1/admin/orders/{order}/invoice

### Task

Task 14 — Order Invoices.

### Specification

- One invoice per confirmed order, issued automatically at supplier confirmation.

### Method / Path

`POST /api/v1/admin/orders/{order}/invoice`

### Authentication

Required. Admin token.

### Behaviour

Issues the invoice for a confirmed order, or returns the existing one. This is the retry path when automatic PDF generation failed. Orders still waiting for supplier confirmation, supplier-unavailable orders and cancelled orders without an invoice answer `422`.

### Success response

`200 OK`

```json
{
  "success": true,
  "message": "Invoice generated.",
  "data": {
    "order": {
      "id": 12,
      "invoice": {
        "id": 4,
        "invoice_number": "INV-2026-000012",
        "status": "ISSUED",
        "issued_at": "2026-11-29T04:10:00+00:00",
        "voided_at": null,
        "total_amount": 21500,
        "currency": "MMK",
        "download_available": true
      }
    }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown order id |
| `422` | `{"errors": {"order": ["An invoice can only be issued for a confirmed order."]}}` | Order was never confirmed or was cancelled before an invoice existed |

---

## GET /api/v1/admin/orders/{order}/invoice/download

### Task

Task 14 — Order Invoices.

### Method / Path

`GET /api/v1/admin/orders/{order}/invoice/download`

### Authentication

Required. Admin token.

### Behaviour

Streams the private invoice PDF as `application/pdf` with an attachment filename of `INV-YYYY-######.pdf`. Cancelled orders keep their invoice downloadable, re-rendered with a `VOID` watermark. The file is regenerated if the stored private file is missing.

### Success response

`200 OK` — binary PDF stream.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | `{"success": false, "message": "Invoice not found."}` | No invoice has been issued for this order |

---

## GET /api/v1/customer/orders/{order}/invoice/download

### Task

Task 14 — Order Invoices.

### Specification

- Customer can only view their own order documents.

### Method / Path

`GET /api/v1/customer/orders/{order}/invoice/download`

### Authentication

Required. Customer token.

### Behaviour

Same private invoice stream as the admin route, but the order must belong to the authenticated customer. A foreign order id answers `404` so ids cannot be probed. The invoice must already have been issued at supplier confirmation.

### Success response

`200 OK` — binary PDF stream.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing or non-customer token |
| `404` | `{"success": false, "message": "Order not found."}` | Order belongs to another customer or does not exist |
| `404` | `{"success": false, "message": "Invoice not found."}` | The order has no issued invoice |

---

## GET /api/v1/notifications

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Database-backed in-app notifications (`notifications` table).
- API returns only the authenticated recipient's notifications.
- API supports unread count, paginated list, mark-as-read, delete and bulk delete.

### Method / Path

`GET /api/v1/notifications`

### Authentication

Required. Customer or Admin token. The recipient is resolved from the bearer token; `recipient_type` / `recipient_id` are never accepted as input.

### Request

| Query | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | No | Default `1`, minimum `1` |
| `per_page` | integer | No | Default `20`, `1`–`50` |
| `unread` | boolean | No | `1` / `true` returns unread rows only |

### Behaviour

Returns the recipient's notifications newest first, together with the unread count used by the React badge. Customer and Admin tokens share this endpoint; a Customer token never sees Admin rows and vice versa.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": 12,
        "type": "ORDER_OUT_FOR_DELIVERY",
        "title": "Order out for delivery",
        "message": "Order ORD-2026-000008 is on its way.",
        "data": {
          "order_id": 8,
          "order_number": "ORD-2026-000008",
          "quotation_request_id": 42
        },
        "quotation_id": null,
        "order_id": 8,
        "is_read": false,
        "read_at": null,
        "created_at": "2026-10-28T09:00:00+00:00"
      }
    ],
    "unread_count": 1,
    "meta": {
      "current_page": 1,
      "per_page": 20,
      "total": 1,
      "last_page": 1
    }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |
| `422` | Validation error | `per_page` out of `1`–`50` or invalid `unread` value |

---

## GET /api/v1/notifications/unread-count

### Task

Task 11 — Email and In-App Notifications.

### Specification

- React polls the notification endpoint every 60 seconds while authenticated.

### Method / Path

`GET /api/v1/notifications/unread-count`

### Authentication

Required. Customer or Admin token.

### Behaviour

Lightweight count-only endpoint for the 60-second polling provider. The React app pauses polling while the browser tab is hidden and stops it on logout.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "unread_count": 3
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |

---

## PATCH /api/v1/notifications/{notification}/read

### Task

Task 11 — Email and In-App Notifications.

### Specification

- API supports mark-as-read for the authenticated recipient.

### Method / Path

`PATCH /api/v1/notifications/{notification}/read`

### Authentication

Required. Customer or Admin token; the notification must belong to the token holder.

### Request

No body.

### Behaviour

Marks one notification as read and stamps `read_at`. The call is idempotent: an already-read notification keeps its original `read_at`. A notification owned by another recipient answers `404` so ids cannot be probed.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "notification": {
      "id": 12,
      "type": "ORDER_OUT_FOR_DELIVERY",
      "title": "Order out for delivery",
      "message": "Order ORD-2026-000008 is on its way.",
      "data": { "order_id": 8 },
      "quotation_id": null,
      "order_id": 8,
      "is_read": true,
      "read_at": "2026-10-28T09:05:00+00:00",
      "created_at": "2026-10-28T09:00:00+00:00"
    },
    "unread_count": 2
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |
| `404` | `{"success": false, "message": "Notification not found."}` | Notification belongs to another recipient or does not exist |

---

## DELETE /api/v1/notifications

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Notification center supports selecting several notifications and deleting them together.

### Method / Path

`DELETE /api/v1/notifications?ids[]=12&ids[]=15`

### Authentication

Required. Customer or Admin token.

### Request

| Query | Type | Required | Notes |
| --- | --- | --- | --- |
| `ids` | integer[] | Yes | 1–100 notification ids; ids owned by another recipient are ignored |

### Behaviour

Deletes every listed notification owned by the token holder in one statement and returns the updated unread count. Ids that belong to another recipient, or no longer exist, are skipped instead of failing the batch, so a stale selection cannot block the rest.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "deleted": 2,
    "unread_count": 1
  },
  "message": "Notifications deleted."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |
| `422` | Validation error | `ids` missing, empty, or more than 100 entries |

---

## DELETE /api/v1/notifications/{notification}

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Notification center lets the recipient remove a notification.

### Method / Path

`DELETE /api/v1/notifications/{notification}`

### Authentication

Required. Customer or Admin token; the notification must belong to the token holder.

### Request

No body.

### Behaviour

Deletes one notification owned by the token holder and returns the updated unread count. A notification owned by another recipient answers `404` so ids cannot be probed. Deleting the same notification twice also answers `404`.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "deleted_id": 12,
    "unread_count": 1
  },
  "message": "Notification deleted."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |
| `404` | `{"success": false, "message": "Notification not found."}` | Notification belongs to another recipient or does not exist |

---

## POST /api/v1/notifications/read-all

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Notification center supports marking every unread notification read.

### Method / Path

`POST /api/v1/notifications/read-all`

### Authentication

Required. Customer or Admin token.

### Request

No body.

### Behaviour

Marks every unread notification owned by the token holder as read. Other recipients' rows are untouched.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "marked": 3,
    "unread_count": 0
  },
  "message": "Notifications marked as read."
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | Authentication error | Missing or invalid token |

---

## GET /api/v1/admin/email-logs

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Email delivery status and error recording in `email_logs`.
- Admin email-log list with delivery errors and resend actions.

### Method / Path

`GET /api/v1/admin/email-logs`

### Authentication

Required. Admin token.

### Request

| Query | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | No | Default `1`, minimum `1` |
| `per_page` | integer | No | Default `20`, `1`–`100` |
| `status` | string | No | `SENT` or `FAILED` |
| `email_type` | string | No | One of `QUOTATION_SENT`, `ORDER_CONFIRMED`, `ORDER_READY_TO_SHIP`, `ORDER_OUT_FOR_DELIVERY`, `PAYMENT_CONFIRMED`, `ORDER_CANCELLED` |
| `search` | string | No | Case-insensitive match on recipient email or subject, max `100` characters |

### Behaviour

Lists every synchronous email attempt newest first with its stored status and error message. Email failure never rolls back the related quotation or order; the failed attempt simply appears here for resend.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "email_logs": [
      {
        "id": 5,
        "recipient_email": "buyer@example.com",
        "related_type": "App\\Models\\Order",
        "related_id": 8,
        "email_type": "ORDER_CONFIRMED",
        "subject": "Order ORD-2026-000008 confirmed",
        "status": "FAILED",
        "sent_at": null,
        "error_message": "Connection refused",
        "resendable": true,
        "created_at": "2026-10-28T09:00:00+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 20,
      "total": 1,
      "last_page": 1
    },
    "statuses": ["SENT", "FAILED"],
    "email_types": [
      "QUOTATION_SENT",
      "ORDER_CONFIRMED",
      "ORDER_READY_TO_SHIP",
      "ORDER_OUT_FOR_DELIVERY",
      "PAYMENT_CONFIRMED",
      "ORDER_CANCELLED"
    ]
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation error | Unknown `status` / `email_type` or `per_page` out of range |

---

## POST /api/v1/admin/email-logs/{emailLog}/resend

### Task

Task 11 — Email and In-App Notifications.

### Specification

- Admin email-log list and resend actions.
- Failure status is kept; resend is an explicit recovery action.

### Method / Path

`POST /api/v1/admin/email-logs/{emailLog}/resend`

### Authentication

Required. Admin token.

### Request

No body.

### Behaviour

Re-renders and sends the original transactional email synchronously. A new `email_logs` row is appended with the fresh result (`SENT` / `FAILED`); the original attempt row is never modified. Quotation emails attach the newest generated private PDF. Every resend writes an `email.resent` audit entry containing the new log id.

Only types in `App\Enums\EmailType` are resendable (`resendable` in the list response). A quotation email is refused once the quotation no longer has `sent_at`; an order email is refused when the related order no longer exists.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "email": {
      "id": 6,
      "recipient_email": "buyer@example.com",
      "related_type": "App\\Models\\Order",
      "related_id": 8,
      "email_type": "ORDER_CONFIRMED",
      "subject": "Order ORD-2026-000008 confirmed",
      "status": "SENT",
      "sent_at": "2026-10-28T10:00:00+00:00",
      "error_message": null,
      "resendable": true,
      "created_at": "2026-10-28T10:00:00+00:00"
    }
  },
  "message": "Email resent."
}
```

The response is still `200` when the resend attempt itself fails: the new log row carries `"status": "FAILED"` and the mail error in `error_message`.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown email log id |
| `422` | `{"success": false, "message": "...", "errors": {"email_log": ["This email type cannot be resent."]}}` | Legacy/unsupported `email_type` or the related record can no longer be resent |

---

## GET /api/v1/admin/audit-logs

### Task

Task 12 — Audit, Security, and Validation Hardening.

### Specification

- `specification/LogicFlow.md` §15 (Audit Logic)
- `specification/DatabaseFlow.md` `audit_logs`
- `specification/RolesPermissions.md` §2 (Admin: view audit logs)

### Method / Path

`GET /api/v1/admin/audit-logs`

### Authentication

Required. Admin token.

### Request

| Query | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | No | Default `1`, minimum `1` |
| `per_page` | integer | No | Default `25`, `1`–`100` |
| `action` | string | No | Exact action key, e.g. `setting.updated`, max `100` characters |
| `entity_type` | string | No | Exact entity type, e.g. `product`, `order`, `setting` |
| `admin_id` | integer | No | Must exist in `admins` |
| `search` | string | No | Case-insensitive match on `action`, `entity_id` or `ip_address`, max `100` characters |
| `from` | date | No | Inclusive lower bound on `created_at` |
| `to` | date | No | Inclusive upper bound; must be on or after `from` |

### Behaviour

Lists the append-only audit trail newest first. Rows are never created, updated or deleted through this endpoint. Each row holds the acting Admin, the action key, the entity type/id, the request IP, and the `old_data` / `new_data` snapshots written by the service that performed the change. `admin` is `null` if the admin account was removed (the audit row is kept).

The response also returns the distinct `actions`, `entity_types` and `admins` currently present so the Admin screen can build filters without extra requests.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "audit_logs": [
      {
        "id": 42,
        "action": "setting.updated",
        "entity_type": "setting",
        "entity_id": "7",
        "old_data": {
          "key": "quotation_validity_days",
          "value": 7
        },
        "new_data": {
          "key": "quotation_validity_days",
          "value": 14
        },
        "ip_address": "127.0.0.1",
        "created_at": "2026-10-28T09:00:00+00:00",
        "admin": {
          "id": 1,
          "name": "CoSupply Admin",
          "email": "admin@example.com"
        }
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 25,
      "total": 1,
      "last_page": 1
    },
    "actions": ["setting.updated"],
    "entity_types": ["setting"],
    "admins": [
      {
        "id": 1,
        "name": "CoSupply Admin",
        "email": "admin@example.com"
      }
    ]
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation error | Unknown `admin_id`, invalid date range, or `per_page` out of range |

---

## GET /api/v1/admin/customers

### Task

Task 12 — Audit, Security, and Validation Hardening.

### Specification

- `specification/RolesPermissions.md` §1–2 (Customer/Admin permissions)
- `specification/ImplementationNotes.md` §3 (Admin screens: Customers)
- `specification/DatabaseFlow.md` `customers`

### Method / Path

`GET /api/v1/admin/customers`

### Authentication

Required. Admin token.

### Request

| Query | Type | Required | Notes |
| --- | --- | --- | --- |
| `page` | integer | No | Default `1`, minimum `1` |
| `per_page` | integer | No | Default `20`, `1`–`100` |
| `status` | string | No | `active`, `inactive` or `suspended` |
| `customer_type` | string | No | `individual` or `business` |
| `search` | string | No | Case-insensitive match on name, phone, email or company name, max `100` characters |

### Behaviour

Read-only customer directory, newest first. Each row exposes the profile fields an Admin needs (name, phone, email, company, account type, status) plus the number of quotation requests and orders owned by that customer. Password hashes and remember tokens are never serialized.

There is intentionally no Admin create/update/delete route for customers: registration and profile edits remain customer-owned. The response also returns the allowed `statuses` and `customer_types` for the filter controls.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "customers": [
      {
        "id": 4,
        "name": "Daw Hla",
        "phone": "09123456789",
        "email": "hla@example.com",
        "company_name": "Hla Trading",
        "customer_type": "business",
        "status": "active",
        "quotation_requests_count": 2,
        "orders_count": 1,
        "created_at": "2026-10-20T08:00:00+00:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 20,
      "total": 1,
      "last_page": 1
    },
    "statuses": ["active", "inactive", "suspended"],
    "customer_types": ["individual", "business"]
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `422` | Validation error | Unknown `status` / `customer_type` or `per_page` out of range |

---

## GET /api/v1/admin/customers/{customer}

### Task

Task 15 — Admin-created Quotation Request.

### Purpose

Read-only profile plus saved addresses used to prefill an admin-compiled
quotation request. Still no Admin write route for customer data.

`200 OK` returns `data.customer` with `id`, `name`, `phone`, `email`,
`company_name`, `customer_type`, `status`, and `addresses[]` where each address
has `id`, `contact_name`, `phone`, `city`, `township`, `ward`, `street`,
`building_no`, `landmark`, `full_address`, `is_default`.

---

## Banners (home-page hero)

Banners are bilingual hero messages for the storefront home page. Each banner
picks one of five background palettes, renders a single static composition with
an optional image beside the text, and carries an optional call-to-action
button. Only `ACTIVE` banners are exposed publicly, ordered by `sort_order` then
`id`; the storefront shows the first one.

### Fields

| Field | Type | Notes |
| --- | --- | --- |
| `title_mm` / `title_en` | string, max 120 | Required |
| `subtitle_mm` / `subtitle_en` | string, max 255 | Optional |
| `cta_label_mm` / `cta_label_en` | string, max 60 | Optional button label |
| `link_url` | string, max 2048 | Optional; must start with `/` or `http(s)://` |
| `image` | file | Optional; JPEG/PNG/WebP, max 4 MB. Shown beside the text when present |
| `sort_order` | integer | Default `0` |
| `status` | `ACTIVE` / `INACTIVE` | Default `ACTIVE` |
| `background_style` | `ink`, `ocean`, `violet`, `ember`, `paper` | Default `ink` |

## GET /api/v1/banners

Public. Returns every active banner in display order.

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "banners": [
      {
        "id": 1,
        "title_mm": "ရုံးတစ်ခုလုံးအတွက် ပစ္စည်းဖြည့်ပါ",
        "title_en": "Stock the whole office",
        "subtitle_mm": "စာရွက်၊ မှင်နှင့် ပရိဘောဂ",
        "subtitle_en": "Paper, ink, furniture & more",
        "cta_label_mm": "ကြည့်ရန်",
        "cta_label_en": "Browse",
        "link_url": "/products",
        "image": "banners/abc123.jpg",
        "image_url": "http://localhost:8000/storage/banners/abc123.jpg",
        "sort_order": 0,
        "background_style": "ocean"
      }
    ]
  }
}
```

## GET /api/v1/admin/banners

Admin only. Paginated list.

### Request

| Query | Notes |
| --- | --- |
| `status` | `ACTIVE` or `INACTIVE` |
| `search` | Matches `title_mm` or `title_en` |
| `sort_by` | `created_at` |
| `sort_direction` | `asc` or `desc` |
| `per_page` | 1–100, default 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "banners": [
      {
        "id": 1,
        "title_mm": "…",
        "title_en": "…",
        "subtitle_mm": null,
        "subtitle_en": null,
        "cta_label_mm": null,
        "cta_label_en": null,
        "link_url": "/products",
        "image": "banners/abc123.jpg",
        "image_url": "http://localhost:8000/storage/banners/abc123.jpg",
        "sort_order": 0,
        "status": "ACTIVE",
        "background_style": "ink",
        "created_at": "2026-11-23T08:00:00+00:00",
        "updated_at": "2026-11-23T08:00:00+00:00"
      }
    ],
    "meta": { "current_page": 1, "per_page": 15, "total": 1, "last_page": 1 }
  }
}
```

## POST /api/v1/admin/banners

Admin only. Multipart form data.

### Request

```
title_mm=ရုံးတစ်ခုလုံးအတွက် ပစ္စည်းဖြည့်ပါ
title_en=Stock the whole office
subtitle_mm=စာရွက်၊ မှင်နှင့် ပရိဘောဂ
subtitle_en=Paper, ink, furniture & more
cta_label_mm=ကြည့်ရန်
cta_label_en=Browse
link_url=/products
sort_order=0
status=ACTIVE
background_style=ocean
image=@banner.jpg
```

### Success response

`201 Created` with `data.banner` (same shape as the admin list item).

## GET /api/v1/admin/banners/{banner}

Admin only. `200 OK` with `data.banner`.

## PUT|PATCH /api/v1/admin/banners/{banner}

Admin only. Multipart form data. All fields are optional; a new `image`
replaces the stored file, and omitting it keeps the current image.
`background_style` accepts `ink`, `ocean`, `violet`, `ember`, or `paper`.
Send `_method=PUT` when posting a file from a browser.

`200 OK` with `data.banner`.

## DELETE /api/v1/admin/banners/{banner}

Admin only. Deletes the row, removes the stored image, and records an audit
log entry. `200 OK` with `{"success": true, "data": null}`.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` / `403` | Authentication/ability errors | Missing token or non-admin token |
| `404` | Not found | Unknown banner id |
| `422` | Validation error | Missing title, unsafe `link_url`, unknown `background_style`, wrong file type or size |

---

## Admin user management (super admin only)

Task 14 — Admin user CRUD. These six routes sit behind `auth:sanctum` +
`admin` + `super_admin`: a token with only the `admin` ability receives
`403 {"success": false, "message": "Forbidden. Super admin access required."}`.
They are separate from `GET /api/v1/admin/admins`, which stays available to
every admin for quotation assignment.

The `AdminUser` shape returned by every endpoint below:

```json
{
  "id": 4,
  "name": "Daw Admin",
  "email": "admin@example.com",
  "phone": "09123456789",
  "role": "super_admin",
  "status": "active",
  "last_login_at": "2026-11-01T08:00:00+00:00",
  "created_at": "2026-10-01T08:00:00+00:00",
  "updated_at": "2026-11-01T08:00:00+00:00"
}
```

`password` and `remember_token` are never returned.

### Specification

- `specification/RolesPermissions.md` (Admin role capabilities)
- `specification/LogicFlow.md` §15 (audit logic)

## GET /api/v1/admin/admin-users

### Method / Path

`GET /api/v1/admin/admin-users`

### Request

Query parameters (all optional):

| Parameter | Values | Notes |
| --- | --- | --- |
| `search` | string, max 100 | Matches `name`, `email`, or `phone` |
| `role` | `admin`, `super_admin` | |
| `status` | `active`, `inactive` | |
| `sort_by` | `created_at` | Defaults to name ascending |
| `sort_direction` | `asc`, `desc` | Defaults to `desc` with `sort_by=created_at` |
| `per_page` | 1–100 | Defaults to 15 |

### Success response

`200 OK`

```json
{
  "success": true,
  "data": {
    "admin_users": [ /* AdminUser */ ],
    "meta": { "current_page": 1, "per_page": 15, "total": 2, "last_page": 1 }
  }
}
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `401` | `{"message": "Unauthenticated."}` | Missing/invalid/revoked token |
| `403` | `{"success": false, "message": "Forbidden. Super admin access required."}` | Regular (non-super) admin |
| `422` | Validation error | Unknown `role`/`status`/`sort_by`, `per_page` outside 1–100 |

---

## POST /api/v1/admin/admin-users

### Request

| Field | Rules |
| --- | --- |
| `name` | required, string, max 255 |
| `email` | required, valid, max 255, unique in `admins` |
| `phone` | nullable, string, max 30 |
| `password` | required, min 8 — stored hashed |
| `role` | optional, `admin` (default) or `super_admin` |
| `status` | optional, `active` (default) or `inactive` |

### Success response

`201 Created` with `data.admin_user` and `"message": "Admin user created."`.
An `admin.created` audit row is written with the new values (never the password).

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `403` | Super admin envelope | Regular admin |
| `422` | Validation error | Duplicate email, short password, unknown role/status |

---

## GET /api/v1/admin/admin-users/{admin_user}

`200 OK` with `data.admin_user`. `404` for an unknown id, `403` for a regular admin.

---

## PATCH /api/v1/admin/admin-users/{admin_user}

### Request

All fields optional; only the supplied fields change:

| Field | Rules |
| --- | --- |
| `name` | required when present, max 255 |
| `email` | required when present, unique ignoring this account |
| `phone` | nullable, max 30 |
| `role` | `admin` or `super_admin` |
| `status` | `active` or `inactive` |

`password` is **ignored** on this route — use the password endpoint below.

### Success response

`200 OK` with `data.admin_user` and `"message": "Admin user updated."`.
An `admin.updated` audit row is written only when a value actually changed.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `403` | Super admin envelope | Regular admin |
| `404` | Model not found | Unknown account id |
| `409` | `{"success": false, "message": "The last active super admin cannot be deleted or demoted. Promote another super admin first."}` | Demoting/deactivating the only active super admin |

---

## PATCH /api/v1/admin/admin-users/{admin_user}/password

### Request

```json
{ "password": "brand-new-password" }
```

`password` is required, minimum 8 characters.

### Success response

`200 OK` with `data.admin_user` and `"message": "Admin password reset."`.

- The password is replaced (hashed) and an `admin.password_reset` audit row is
  written with `new_data.password = "***"` — the real value is never logged.
- Every API token belonging to the **target** account is revoked, so their
  other sessions must sign in again. The acting admin keeps their own session.

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `403` | Super admin envelope | Regular admin |
| `404` | Model not found | Unknown account id |
| `422` | Validation error | Missing or shorter-than-8 password |

---

## DELETE /api/v1/admin/admin-users/{admin_user}

Hard delete. An `admin.deleted` audit row is written with the previous values.

### Success response

`200 OK`

```json
{ "success": true, "data": null, "message": "Admin user deleted." }
```

### Error responses

| Status | Body | Cause |
| --- | --- | --- |
| `403` | Super admin envelope | Regular admin |
| `404` | Model not found | Unknown account id |
| `409` | `{"success": false, "message": "You cannot delete your own admin account."}` | Self-delete |
| `409` | `{"success": false, "message": "The last active super admin cannot be deleted or demoted. Promote another super admin first."}` | Last active super admin |
| `409` | `{"success": false, "message": "Admin user cannot be deleted because quotation requests are assigned to them. Reassign them first."}` | `quotation_requests.assigned_admin_id` points at the account |
| `409` | `{"success": false, "message": "Admin user cannot be deleted because their account is referenced by existing records. Set the status to inactive instead."}` | Any other foreign key (audit logs, created records, …) |

---

# AI Support Chat (Task 17)

Storefront support assistant. Public endpoints use an opaque `X-Support-Token`
header and accept an optional `Authorization: Bearer <customer token>`. The
visitor token is bound to one identity (guest or one customer); the API returns
a new `session_token` when the identity changes.

Responses use the standard `{ "success": true, "data": ... }` envelope.
Validation errors use Laravel's `422` shape.

## Public endpoints

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/api/v1/support/config` | none |
| POST | `/api/v1/support/session` | optional bearer |
| POST | `/api/v1/support/messages` | `X-Support-Token` + optional bearer |
| GET | `/api/v1/support/messages` | `X-Support-Token` + optional bearer |
| POST | `/api/v1/support/conversations/new` | `X-Support-Token` + optional bearer |

### GET /api/v1/support/config

```json
{ "success": true, "data": { "enabled": false, "disabled_reason": "disabled" } }
```

`disabled_reason` is one of `disabled`, `budget`, `daily_limit` or `null`.
Channels are rendered by the SPA from `contactDetails.ts`.

### POST /api/v1/support/session

Request: `{ "locale": "en" }` (optional, `en` or `my`).

```json
{ "success": true, "data": { "session_token": "<64 hex>", "rotated": false } }
```

`session_token` is non-null only when a new token was issued or the identity
changed. Store it in `localStorage` and send it as `X-Support-Token`.

### POST /api/v1/support/messages

Request: `{ "message": "Do you have A4 paper?", "client_message_id": "optional", "locale": "en" }`.

Optional page context (allow-listed keys only): `{ "page": { "key": "product_detail", "entity_id": 12 } }`.
`key` is one of `home`, `contact`, `product_list`, `product_detail`, `category_list`,
`cart`, `login`, `register`, `dashboard`, `profile`, `notifications`,
`quotation_list`, `quotation_form`, `quotation_form_excel`, `quotation_detail`,
`order_list`, `order_detail`. Only `product_detail` sends `entity_id`. The raw
URL is never forwarded; an unknown key returns `422`.

Success (`200`):

```json
{
  "success": true,
  "data": {
    "conversation_id": "uuid",
    "outcome": "answer",
    "answer": "Yes. ...",
    "products": [{ "id": 12, "name": "A4 copy paper", "url": "/products/12" }],
    "handoff": null,
    "remaining_messages": 27,
    "session_token": null
  }
}
```

`outcome` is `answer`, `answer_with_caveat`, `handoff` or `refuse`.
`handoff.reason` is `needs_human`, `repeated_failures`, `guest` or
`provider_error`. `remaining_messages` is the daily allowance left for the
whole support chat; the super admin sets it in Admin > Settings.

### GET /api/v1/support/messages

Returns `{ "messages": [{ "id", "role", "content", "created_at" }], "conversation_id": "uuid", "remaining_messages": 27, "session_token": null }`
for the visitor's latest open conversation. Product chips are not stored in
the history payload; they return with the next assistant reply.

### POST /api/v1/support/conversations/new

Closes the current conversation: `{ "closed": true, "session_token": null }`.

### Error responses

| Status | Message | Cause |
| --- | --- | --- |
| `401` | `invalid_session` | Missing or unknown `X-Support-Token` |
| `404` | `not_found` | Conversation not owned by the visitor |
| `422` | Validation error | Empty or oversized message |
| `429` | `rate_limited` | More than 20 requests/hour for this IP + token |
| `429` | `limit_reached` | `errors.reason.0` is `disabled`, `budget` or `daily_limit` |
| `500` | `server_error` | Unexpected failure |

A provider timeout or 5xx is returned as `200` with
`outcome = "handoff"` and `handoff.reason = "provider_error"`, so the widget can
show the human channels without losing the draft.

## Admin endpoints

All require `auth:sanctum` + `admin`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/admin/support/conversations` | Paginated list (`customer_id`, `date_from`, `date_to`, `per_page`) |
| GET | `/api/v1/admin/support/conversations/{id}` | Transcript and conversation metadata |
| DELETE | `/api/v1/admin/support/conversations/{id}` | Hard delete sidecar, SDK conversation and messages; audit `support.conversation.deleted` |
| GET | `/api/v1/admin/support/usage` | `{ today, month, all_time, budget_micro_usd, daily_limit, remaining_today }` |
| POST | `/api/v1/admin/support/ai/test` | Check the saved DeepSeek key against the free balance endpoint |

`budget_micro_usd` and `cost_micro_usd` are USD multiplied by 1,000,000. The
usage buckets include calls, input/output/cache tokens, total tokens and the
peak/off-peak cost split. `all_time` is the application's own usage, not the
DeepSeek account balance.
