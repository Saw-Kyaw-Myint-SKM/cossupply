# CoSupply AI Agent — Code နှင့် Logic လမ်းညွှန်

> ဒီစာတမ်းက CoSupply storefront ရဲ့ AI Support Assistant နဲ့ ပတ်သက်တဲ့ backend, tools, services, API, frontend widget နှင့် admin code အားလုံးကို ရှင်းပြထားပါတယ်။

---

## 1. AI Agent ဆိုတာ ဘာလဲ

ဒီ project ထဲက “AI agent” ဆိုတာ general-purpose autonomous agent မဟုတ်ပါ။ Storefront မှာ customer တွေကို ပစ္စည်း၊ quotation၊ order၊ delivery နှင့် COD အကြောင်း ဖြေပေးတဲ့ **CoSupply AI Support Assistant** ဖြစ်ပါတယ်။

- **Backend:** Laravel AI SDK (`laravel/ai ^1.5`)
- **Provider/Model:** DeepSeek `deepseek-flash`
- **Transport:** Synchronous JSON (streaming မရှိ)
- **Output:** Structured output `{outcome, answer, product_ids[], handoff_reason}`
- **Grounding:** Read-only tools ၅ ခု + business facts
- **Frontend:** React floating chat widget
- **Launch state:** `ai_support_enabled = false` (admin enable မလုပ်မချင်း ပိတ်ထား)

---

## 2. အလုံးစုံ Flow (End-to-End)

```text
React SupportWidget
   │  X-Support-Token + optional Sanctum bearer
   ▼
POST /api/v1/support/messages
   │
   ├─ Session/identity check (token ↔ customer binding)
   ├─ Rate limit (20/hour per token+IP)
   ├─ Cost guard (feature on? budget? daily limit?)
   ├─ SupportAgent (DeepSeek) + read-only tools
   │     ├─ searchProducts
   │     ├─ getProduct
   │     ├─ getSupplierDeliveryInfo
   │     ├─ getMyQuotation
   │     └─ getMyOrder
   ├─ Structured output validation
   ├─ Product links server-side ပြန်တည်ဆောက်
   ├─ Conversation counters + token usage သိမ်း
   ▼
JSON { outcome, answer, products, handoff, remaining_messages }
```

---

## 3. Backend File Map

| Area | Files |
|---|---|
| Agent | `laravel-api/app/Ai/Agents/SupportAgent.php` |
| Tools | `laravel-api/app/Ai/Tools/*.php` |
| Chat logic | `app/Services/Support/SupportChatService.php` |
| Session | `SupportSessionService.php` |
| Conversation | `SupportConversationService.php` |
| Cost/usage | `SupportCostGuard.php` |
| Page context | `SupportPageContext.php` |
| Message parsing | `SupportMessageContent.php` |
| Tool payload | `SupportProductPresenter.php`, `SupportToolResult.php` |
| Retention | `SupportRetentionService.php` |
| Public API | `app/Http/Controllers/Api/V1/SupportController.php` |
| Admin API | `app/Http/Controllers/Api/V1/AdminSupportController.php` |
| Models | `SupportVisitor`, `SupportConversation`, `SupportUsageDaily` |
| Request | `app/Http/Requests/Api/V1/SendSupportMessageRequest.php` |
| Command | `app/Console/Commands/SupportPurgeCommand.php` |
| Config | `config/ai.php`, `config/ai_support.php` |
| Frontend | `react-app/src/features/support/**` |
| Admin UI | `react-app/src/features/admin/pages/SupportConversationsPage.tsx`, `SupportConversationDetailPage.tsx` |

---

## 4. `SupportAgent` — Agent ရဲ့ အဓိက Class

`SupportAgent` က အောက်ပါ interface/trait တွေကို သုံးပါတယ်:

```php
implements Agent, Conversational, HasProviderOptions,
           HasStructuredOutput, HasTools

use Promptable, RemembersConversations;
```

### 4.1 Attributes နှင့် Model Settings

```php
#[Provider(Lab::DeepSeek)]
#[Temperature(0.2)]
```

- Provider က DeepSeek။
- Temperature `0.2` ဖြစ်လို့ answer က တော်တော် deterministic ဖြစ်ပါတယ်။
- Model, timeout, max steps, max tokens တွေကို config ကနေ ယူပါတယ်:

| Setting | Default |
|---|---|
| Model | `deepseek-flash` |
| Timeout | 60s |
| Max steps | 4 |
| Max tokens | 1000 |

`maxSteps` က tool-calling loop ကို ကန့်သတ်ပါတယ်။ ဒါကြောင့် model က tool ကို အကြိမ်အများကြီး ခေါ်ပြီး cost မတက်နိုင်ပါ။

### 4.2 Constructor က ရရှိတဲ့ Data

```php
SupportVisitor $visitor
?Customer $customer
string $locale
?array $page
?string $lastFailedMessage
```

- `$visitor` — anonymous/signed-in visitor row။
- `$customer` — Sanctum token ကနေ ရတဲ့ customer။ Request input ကနေ **ဘယ်တော့မှ** မယူပါ။
- `$locale` — `en` သို့မဟုတ် `my`။
- `$page` — SPA က ပို့တဲ့ allow-listed page metadata။
- `$lastFailedMessage` — provider error ဖြစ်ခဲ့တဲ့အခါ သိမ်းထားတဲ့ ယခင် message။

### 4.3 Instructions (System Prompt) Logic

`instructions()` က system prompt ကို dynamic ဖန်တီးပါတယ်။ ပါဝင်တာတွေ:

1. **Company facts** — `SettingService` ကနေ company name, phone, email, address။
2. **Supplier display mode** — `CARD`, `NAME`, `HIDDEN`။ `HIDDEN` ဆိုရင် supplier နာမည် မဖော်ပြရ။
3. **Current page context** — `SupportPageContext::label()` နှင့် next-step hint။
4. **Customer state** — signed-in customer သို့မဟုတ် guest; quotation/order အတွက် sign-in လိုတာကို ညွှန်။
5. **Decision procedure** — understand → clarify → tool choice → verify → reply → loop guard။
6. **Clarify unclear messages** — မရှင်းလင်းရင် ခန့်မှန်းမယူဘဲ `suggestions` chips ၂–၄ ခုနဲ့ ပြန်မေး။
7. **Guide when unsure** — user မသိရင် situational question တစ်ခုနဲ့ chips ၂–၄ ခု မေးပြီး၊ ဖြေတဲ့အပေါ်မူတည်ပြီး အဆင့် ၃ ဆင့်အထိ လမ်းညွှန်။
8. **Previous turn failure** — ယခင် message ကို quote လုပ်ပြီး “ဒီအကြောင်း ပြန်ဖြေပါ” လို့ ညွှန်ပါတယ်။
9. **Language rule** — customer ရဲ့ နောက်ဆုံး message ဘာသာစကားအတိုင်း ဖြေရမယ်။
10. **Tone/emoji rule** — human staff လို ဖြေရမယ်၊ emoji 1–2 ခုပဲ။
11. **Scope** — products, quotation, order, delivery, COD, account/cart, contact သာ။
12. **Business facts** — quotation flow, Excel/CSV upload, order status, COD only, delivery fee, currency MMK စသဖြင့်။
13. **Rules** — catalog first, tool result မရှိဘဲ product မရှိတယ်လို့ မပြောရ၊ action မလုပ်ရ၊ discount/refund/warranty မကတိမပေးရ၊ PII မတောင်းရ။
14. **Product suggestion policy** — `similar_products` ကို exact match အနေနဲ့ မဖော်ပြရ။

Prompt-injection ကာကွယ်ဖို့ `quoteForPrompt()` က customer text ကို newline/quote ဖျက်ပြီး 300 စာလုံးအထိ ဖြတ်ပါတယ်။ Page metadata ကလည်း allow-listed key သာ ဖြစ်ပါတယ်။

### 4.4 Tools

`tools()` က read-only tool ၅ ခု ပေးပါတယ်:

```php
SearchProducts,
GetProduct,
GetSupplierDeliveryInfo,
new GetMyQuotation($this->customer),
new GetMyOrder($this->customer),
```

`GetMyQuotation` နှင့် `GetMyOrder` ကို customer instance နှင့် တိုက်ရိုက် construct လုပ်ထားတာကြောင့် model က customer id ကို ပြောင်းပြီး အခြားသူ data မယူနိုင်ပါ။

### 4.5 Provider Options

DeepSeek thinking mode ကို `AI_SUPPORT_THINKING` env (config `ai_support.thinking`) နဲ့ ထိန်းပါတယ်။ Default က **enabled** ဖြစ်ပါတယ်:

```php
['thinking' => ['type' => config('ai_support.thinking') ? 'enabled' : 'disabled']]
```

Thinking mode က နှေးကာ temperature ကို ignore လုပ်ပေမယ့် agent က decision procedure ကို လိုက်နာပြီး tool result နဲ့ ချိတ်ဆက်ဖို့ ကူညီပါတယ်။ လိုအပ်ရင် `.env` မှာ `AI_SUPPORT_THINKING=false` ထားပြီး ပိတ်နိုင်ပါတယ်။

Thinking mode က tool turn တွေမှာ တစ်ခါတလေ content ဗလာ ပြန်တတ်ပါတယ်။ ဒါကြောင့် `SupportChatService` က structured answer ဗလာဖြစ်ရင် thinking မပါဘဲ **တစ်ကြိမ်** ပြန် run ပြီး သိမ်းထားတဲ့ empty assistant turn ကို အဖြေကောင်းနဲ့ အစားထိုးပါတယ်။

### 4.6 Structured Output Schema

Model က JSON အနေနဲ့ ပြန်ရပါတယ်:

| Field | ရှင်းလင်းချက် |
|---|---|
| `outcome` | `answer`, `answer_with_caveat`, `handoff`, `refuse` |
| `answer` | ဖြေချက် စာသား (အများဆုံး 900) |
| `product_ids` | Tool က ပြန်ပေးခဲ့တဲ့ product ids သာ |
| `suggestions` | မေးခွန်းပြန်မေးတဲ့အခါ ပြမယ့် 2–4 ခုသော chip label (မလိုရင် empty) |
| `handoff_reason` | `sign_in`, `human`, `policy`, `unknown` |

Product link/URL ကို model မရေးရပါ။ Server က product id တွေကနေ `/products/{id}` ကို ပြန်တည်ဆောက်ပါတယ်။

---

## 5. Tools တစ်ခုချင်း Logic

### 5.1 `SearchProducts`

- `query` (1–200), optional `category_id`, optional `limit` (default 3, max 5)။
- `PUBLISHED` product တွေကိုပဲ ရှာပါတယ်။
- ရှာတဲ့ field တွေ: `name_mm`, `name_en`, `sku`, `brand`, `model`, `size`, `color`, `description`, `specification`, category name။
- **Bilingual alias map** (`config/ai_support.php` → `search_aliases`) နဲ့ query ကို expand လုပ်ပါတယ်။ ဥပမာ “T-shirt” → “တီရှပ်”။
- `A4`, `MDL0007` လို letter+digit token တွေကို သီးခြား ရှာပါတယ်။ ဒါပေမယ့် “10” လို quantity သက်သက်ကို product term မလုပ်ပါ။
- Exact match မရှိရင်:
  1. `similar_search_terms` map နဲ့ ထပ်ရှာ။
  2. မရရင် matching category ထဲက product တွေ ယူ။
  3. ရလဒ်ကို `match: exact | similar | none` နဲ့ `products` / `similar_products` အနေနဲ့ ပြန်ပါတယ်။
- `SupportProductPresenter::summary()` က public data သာ ပြန်ပါတယ်။ Wholesale price, exact stock quantity, supplier note မပါပါ။

### 5.2 `GetProduct`

- `product_id` နဲ့ `PUBLISHED` product တစ်ခုကို ယူ။
- မရှိရင် `{"error":"not_found"}`။
- Detail မှာ specification, size, colour, price, MOQ, stock status ပါတယ်။

### 5.3 `GetSupplierDeliveryInfo`

- `supplier_id` နဲ့ active supplier ရဲ့ delivery area/time ကို ယူ။
- Storefront supplier display mode `HIDDEN` ဆိုရင် `not_found` ပြန်တယ်။
- Supplier မရှိရင်လည်း `not_found`။

### 5.4 `GetMyQuotation`

- Customer မရှိရင် `unauthenticated`။
- `customer_id` နဲ့ scope လုပ်ထားတယ်။ အခြားသူရဲ့ quotation number ဆိုရင် `not_found` ပြန်တယ် (403 မဟုတ်)။ ဒါက enumeration ကို ကာကွယ်တာပါ။
- `quotation_number` မပေးရင် နောက်ဆုံး quotation request ကို ယူ။
- ပြန်တဲ့ data: request status, current version, valid_until, items, discount, delivery fee, service fee, total, `can_accept`, `is_expired`, order summary။
- `can_accept` က current version ဖြစ်ပြီး expire မဖြစ်၊ status က `SENT` သို့မဟုတ် `VIEWED` ဖြစ်မှ true။

### 5.5 `GetMyOrder`

- Customer မရှိရင် `unauthenticated`။
- `customer_id` နဲ့ scope လုပ်ထားတယ်။ အခြားသူ order number ဆိုရင် `not_found`။
- `order_number` မပေးရင် နောက်ဆုံး order ကို ယူ။
- ပြန်တဲ့ data: order/payment/delivery status, totals, items (အများဆုံး 8), delivery info, COD summary။
- Customer ရဲ့ address/phone/email မပါပါ။

### 5.6 Tool Result Size Control

`SupportToolResult::json()` က payload ကို 2048 bytes အောက် ထိန်းပါတယ်။ ကျော်ရင် အစဉ်လိုက် ဖြတ်ပါတယ်:

1. `description`, `specification` ဖျက်။
2. `similar_products` ကို 2 → 0 ဖြတ်။
3. `items` ကို 3 → 1 ဖြတ်။
4. `products` ကို 3 → 1 ဖြတ်။
5. မရသေးရင် `result_too_large` error ပြန်။

ဒါက model context နှင့် cost ကို ထိန်းတာပါ။

---

## 6. `SupportChatService` — တစ် Turn ရဲ့ အဓိက Logic

`send()` က အောက်ပါအစဉ်အတိုင်း အလုပ်လုပ်ပါတယ်:

1. Visitor ရဲ့ open conversation ကို ရှာ။
2. `SupportCostGuard::blockReason()` စစ်။
   - feature disabled → `disabled`
   - monthly budget ပြည့် → `budget`
   - daily limit ပြည့် → `daily_limit`
3. ရပ်ရင် `SupportLimitException` ပစ် → API က 429 ပြန်။
4. `SupportAgent` ကို construct လုပ်။
5. `continueOrStart($conversationId, as: $visitor)->prompt($message)` ခေါ်။
6. Provider error ဖြစ်ရင်:
   - Exception ကို report လုပ်။
   - `recordProviderFailure()` နဲ့ message ကို `last_failed_message` မှာ သိမ်း။
   - `SupportUnavailableException` ပစ် → API က 503 ပြန်။
7. အောင်မြင်ရင် conversation id ယူ၊ sidecar မရှိသေးရင် `start()` လုပ်။
8. Structured response ကို validate လုပ်:
   - outcome မမှန်ရင် `answer` သတ်မှတ်။
   - answer ဗလာဖြစ်ရင် `handoff` + fallback answer။
   - product ids ကို positive integer, unique, max 5 ပဲ လက်ခံ။
9. Answer ကို clean လုပ်:
   - HTML tag ဖျက်။
   - `http://`, `https://`, `www.` URL ဖျက်။
   - space/newline ညှိ။
   - 900 စာလုံးအထိ ဖြတ်။
10. Conversation counters `record()` လုပ်။
11. `clearProviderFailure()` လုပ်။
12. Usage/cost ကို `SupportCostGuard::record()` နဲ့ သိမ်း။
13. Product links တည်ဆောက် — `PUBLISHED` ဖြစ်တဲ့ id တွေသာ၊ URL က server က ရေးတယ်။
14. Response ပြန်။

### 6.1 Handoff Logic

`handoffPayload()`:

- `consecutive_failures >= 2` ဆိုရင် `repeated_failures`။
- outcome က `handoff` မဟုတ်ရင် handoff မပြ။
- `handoff_reason = sign_in` ဆိုရင် `guest`။
- ကျန်တာ `needs_human`။

`SupportConversationService::record()` က `handoff`/`refuse` ဖြစ်တိုင်း `consecutive_failures` တင်တယ်၊ မဟုတ်ရင် 0 ပြန်ထားတယ်။

### 6.2 Empty Answer Retry

Thinking mode နဲ့ tool ခေါ်တဲ့ turn တွေမှာ model က content ဗလာ ပြန်တတ်တယ်။ `SupportChatService` က:

1. Structured answer ဗလာဖြစ်ရင် `forceNonThinking: true` နဲ့ agent အသစ်တစ်ခု ဖန်တီးတယ်။
2. Customer ရဲ့ message ကို ထပ်မံ prompt လုပ်တယ် (tool တွေ ပြန် run နိုင်တယ်)။
3. Retry အောင်မြင်ရင် သိမ်းထားတဲ့ empty assistant turn ကို `ConversationMessage` ကနေ အဖြေကောင်းနဲ့ update လုပ်တယ်။
4. Retry မအောင်မြင်ရင်တော့ ပုံမှန် handoff fallback ကို ပြန်တယ်။

ဒါကြောင့် thinking mode ဖွင့်ထားရင်တောင် quotation/order tool turn တွေ မလွတ်နိုင်ပါ။

---

## 7. Session နှင့် Identity Logic

`SupportSessionService::resolve()`:

- Raw token ကို SHA-256 hash လုပ်ပြီး ရှာ။
- Token က လက်ရှိ identity (customer id သို့မဟုတ် guest null) နဲ့ တူရင် ရှိပြီးသား visitor ကို ပြန်သုံး။
- မတူရင် **visitor အသစ် + token အသစ်** ဖန်တီး။
- `rotated: true` ပြန်။

ဒါကြောင့် shared browser မှာ guest → login ဖြစ်တာနဲ့ အရင် guest ရဲ့ chat history ကို မမြင်နိုင်ပါ။ Logout ဖြစ်ရင်လည်း token ဖျက်ပြီး history ကို ရှင်းပါတယ်။

`support_visitors.token_hash` သာ DB မှာ သိမ်းတယ်။ Raw token ကို SPA ဆီ တစ်ခါပဲ ပြန်ပေးတယ်။

---

## 8. Model နှင့် Table တွေ

### 8.1 `support_visitors`

- `token_hash` unique
- `ip_address`, `locale`, `customer_id`
- `last_failed_message`, `last_failed_at`
- `last_seen_at`

### 8.2 `support_conversations` (sidecar)

SDK ရဲ့ `agent_conversations` နဲ့ တွဲထားတဲ့ row:

- `conversation_id`
- `visitor_id`, `customer_id`
- `message_count`
- `consecutive_failures`
- `last_outcome`
- `needs_handoff`
- `last_activity_at`, `closed_at`

### 8.3 `support_usage_daily`

- တစ်ရက်ကို row တစ်ခု။
- `calls`, input/output tokens, cache tokens, `cost_micro_usd`။
- `peak_calls`, `off_peak_calls`, `peak_cost_micro_usd`, `off_peak_cost_micro_usd` — DeepSeek ရဲ့ peak/off-peak billing split။
- Rows အဟောင်းတွေမှာ split မရှိလို့ `legacy_cost_micro_usd` အနေနဲ့ သီးခြား ပြပါတယ်။

### 8.4 SDK tables

- `agent_conversations`
- `agent_conversation_messages`

`messages()` relationship က `conversation_id` နဲ့ ချိတ်ထားတယ်။ SDK table နှစ်ခုကြား FK မရှိလို့ delete/purge လုပ်တဲ့အခါ messages ကို အရင်ဖျက်ရတယ်။

---

## 9. API Endpoints နှင့် Controller Logic

### 9.1 Public endpoints (`routes/api.php`)

| Method | Path | လုပ်ဆောင်ချက် |
|---|---|---|
| GET | `/api/v1/support/config` | Feature enabled/disabled ပြန် |
| POST | `/api/v1/support/session` | Visitor token ဖန်တီး/ပြန်သုံး |
| POST | `/api/v1/support/messages` | Message ပို့၊ AI answer ယူ |
| GET | `/api/v1/support/messages` | လက်ရှိ conversation history |
| POST | `/api/v1/support/conversations/new` | လက်ရှိ conversation ပိတ်၊ အသစ်စ |

### 9.2 Rate Limits

`AppServiceProvider` မှာ:

- `ai-support`: **20/hour** per token + IP (paid model calls)
- `support-session`: 60/hour per IP
- `support-read`: 120/minute per token + IP

### 9.3 `SupportController::messages()`

1. `X-Support-Token` မပါရင် 401 `invalid_session`။
2. Token မရှိရင် 401။
3. `resolve()` နဲ့ identity စစ်/rotate။
4. `client_message_id` ရှိရင် 5 မိနစ် cache နဲ့ duplicate ကာကွယ်။
5. `SupportChatService::send()` ခေါ်။
6. `SupportLimitException` → 429 `limit_reached` + reason။
7. `SupportUnavailableException` → 503 `provider_unavailable`။
8. အောင်မြင်ရင် response + `session_token` (rotate ဖြစ်မှ) ပြန်။
9. 1% အလေးချိန်နဲ့ `maybePurge()` ခေါ်။

### 9.4 Request Validation

`SendSupportMessageRequest`:

- `message`: required, string, max 1000
- `client_message_id`: optional, max 64
- `locale`: `en`/`my`
- `page.key`: allow-listed key သာ
- `page.entity_id`: optional positive integer

---

## 10. Cost Guard နှင့် Usage Logic

`SupportCostGuard`:

- **Before call**: feature toggle, monthly budget, daily limit စစ်။
- **After call**: `TextUsage` ကနေ token တွေ ယူပြီး cost တွက်။
- Cost formula:
  - uncached input × input price
  - cache read × cache read price
  - cache write × cache write price
  - output × output price
- `SupportPricing` က DeepSeek ရဲ့ peak/off-peak rate ကို ခွဲပြီး တွက်တယ်:
  - Peak: UTC 01:00–04:00, 06:00–10:00, Mon–Fri
  - Off-peak: ကျန်အချိန်အားလုံး (peak ရဲ့ တစ်ဝက်)
- `cacheReadInputTokens` နဲ့ `cacheWriteInputTokens` ကို input ထဲက နုတ်ပြီးမှ uncached input ကို တွက်။
- ရလဒ်ကို micro-USD (USD × 1,000,000) အနေနဲ့ integer သိမ်း။
- `summary()` က admin panel အတွက် today/month/all-time usage (calls, tokens, cost) နဲ့ budget/remaining ပြန်။
- `support:cost:recalculate` command က SDK message usage ကနေ သမိုင်းဝင် cost ကို ပြန်တွက်နိုင်တယ်။

Daily limit က `ai_support_daily_message_limit` setting ကနေ ယူတယ်။ Setting မရှိရင် config default 30 ကို သုံး။ ဒီ key က **super admin only** ဖြစ်တယ်။

---

## 11. Page Context Logic

Frontend က URL ကို တိုက်ရိုက် မပို့ပါ။ `supportPageContextFromPath()` က လက်ရှိ route ကို allow-listed key တစ်ခုအဖြစ် ပြောင်းတယ်။ ဥပမာ:

- `/` → `home`
- `/products/12` → `product_detail` + `entity_id: 12`
- `/cart` → `cart`
- `/quotations/new/excel` → `quotation_form_excel`
- `/admin/...` → `null`

Backend က `SupportPageContext::normalize()` နဲ့ ထပ်မံ validate လုပ်တယ်။ ဒါကြောင့် page context က prompt injection channel မဖြစ်နိုင်ပါ။

`nextStepHint()` က page အလိုက် “နောက်တစ်ဆင့်” အကြံပြုချက် တစ်ကြောင်း ပေးတယ်။

---

## 12. History နှင့် Message Parsing

SDK က assistant turn ကို structured JSON string အနေနဲ့ သိမ်းတယ်:

```json
{"outcome":"answer","answer":"...","product_ids":[12]}
```

`SupportMessageContent::parse()`:

- `assistant` role ဆိုရင် JSON decode လုပ်။
- `answer` ကို ယူပြီး `outcome`, `product_ids` ကို validate လုပ်။
- JSON မဟုတ်ရင် raw content ကို ပြန်။
- `user` role ဆိုရင် raw content ပြန်။

`SupportChatService::history()` က open conversation ရဲ့ user/assistant messages တွေကို order လိုက်ယူပြီး product links ပြန်တည်ဆောက်ကာ frontend အတွက် ပြန်ပေးတယ်။

---

## 13. Retention / Purge Logic

`SupportRetentionService::purge()`:

1. `retention_days` (default 90) ထက် ကျော်တဲ့ SDK conversations ကို limit နဲ့ ယူ။
2. Messages တွေကို အရင်ဖျက်။
3. Conversations ဖျက်။
4. Sidecar rows ဖျက်။
5. ကျန်နေတဲ့ stale sidecars ဖျက်။
6. ကျော်လွန်တဲ့ `last_failed_message` ကို null လုပ်။
7. ကျော်လွန်တဲ့ usage days ဖျက်။

`SupportPurgeCommand`:

```bash
php artisan support:purge --days=90 --limit=200
```

Batch လိုက် လုပ်ပြီး ကုန်တဲ့အထိ ထပ်လုပ်။ Laravel scheduler မရှိလို့ cPanel cron ကနေ တိုက်ရိုက် ခေါ်ဖို့ ရည်ရွယ်ထားတယ်။

`maybePurge()` က request တစ်ခုချင်းစီမှာ 1/100 အလေးချိန်နဲ့ limit 25 ပဲ လုပ်တယ်။

---

## 14. Frontend Support Widget Logic

### 14.1 `supportApi.ts`

ဒါက server နဲ့ ဆက်သွယ်တဲ့ layer ပါ။

- Token ကို `localStorage` မှာ `cossupply.support.token` အနေနဲ့ သိမ်း။
- Notice acceptance ကို `cossupply.support.notice` မှာ သိမ်း။
- Config ကို 60 စက္ကန့် cache လုပ်ပြီး in-flight promise ကို share လုပ်။
- Response ကို normalize လုပ် — products, handoff, outcome, remaining messages။
- Error mapping:
  - 401 → `invalid_session`
  - 404 → `not_found`
  - 422 → `validation_failed`
  - 429 → `limit_reached` သို့မဟုတ် `rate_limited`
  - network → `network_error`
  - အခြား → `server_error`
- `invalid_session` ဖြစ်ရင် token ဖျက်။
- Token rotate ဖြစ်ရင် token အသစ် သိမ်း။

### 14.2 `supportChatState.ts` — State Machine

ဒါက pure reducer ပါ။ States:

- `configStatus`: loading/ready/error
- `isOpen`
- `noticeAccepted`
- `messages`
- `historyStatus`
- `sending`, `typing`
- `error`
- `lastFailedMessage`, `lastFailedClientMessageId`
- `handoff`
- `remainingMessages`
- `limitReason`
- `rateLimited`

အဓိက logic:

- Notice မလက်ခံရင် message မပို့နိုင်။
- `handoff.reason === 'cap'` သို့မဟုတ် remaining ≤ 0 ဆိုရင် composer ပိတ်။
- Human handoff ဖြစ်ရင်တော့ composer ဖွင့်ထားပြီး customer ဆက်ရေးနိုင်။
- `send/start` မှာ typing indicator ဖွင့်။
- `send/success` မှာ answer ထည့်၊ remaining/handoff update။
- Token rotation ဖြစ်ရင် ယခင် user message တစ်ခုပဲ ချန်ပြီး history ရှင်း။
- `limit/reached` မှာ cap handoff card ပြ။
- `rate/limited` မှာ rate-limit state ပြ။
- Logout မှာ messages အားလုံး ရှင်း။

### 14.3 `supportTurn.ts` — Turn Orchestration

ဒါက retry/recovery rule တွေကို တစ်နေရာတည်းမှာ ထားတယ်:

1. Send gate စစ်။
2. Message trim + 1000 char limit စစ်။
3. User message ကို state ထဲ ထည့်။
4. Token မရှိရင် session အသစ် ဖန်တီး။
5. Message ပို့။
6. `invalid_session` ရရင်:
   - session အသစ် ဖန်တီး။
   - တစ်ခါပဲ ပြန်ပို့။
7. `not_found` ရရင်:
   - `startNewConversation()` ခေါ်။
   - တစ်ခါပဲ ပြန်ပို့။
8. အောင်မြင်ရင် assistant message ထည့်၊ remaining/handoff update။
9. `limit_reached` ရရင် cap card ပြ။
10. အခြား error ရရင် retry အတွက် message ကို သိမ်း။

`clientMessageId` ကို retry မှာ ပြန်သုံးတာကြောင့် server က duplicate message ကို dedupe လုပ်နိုင်တယ်။

### 14.4 `useSupportChat.ts` — React Hook

- Config တစ်ခါ load။
- Token ရှိရင် history restore။
- Login/logout/account ပြောင်းရင် token ဖျက် + messages ရှင်း။
- အခြား tab က logout ဖြစ်ရင် `storage` event နဲ့ ရှင်း။
- `sendingRef` နဲ့ double-click guard။
- `send`, `retry`, `startNewChat`, `acceptNotice`, `open/close/toggle` ပေး။

### 14.5 UI Components

- `SupportWidget` — launcher + panel mount။ Feature disabled ရင် လုံးဝ မပြ။
- `SupportPanel` — notice gate, greeting, starter chips, message list, typing, error/retry, sign-in card, handoff card, composer။
- `SupportNotice` — ပထမဆုံး message မတိုင်ခင် AI disclaimer။
- `SupportHandoffCard` — Viber/Telegram/email/phone channel ပြ။
- `SupportSignInCard` — quotation/order အတွက် login လိုတဲ့အခါ။
- Focus trap, Escape close, `aria-live` စတဲ့ accessibility ပါ။

### 14.6 Handoff Channels

`supportChannels.ts`:

- Server က channel id တွေ ပို့။
- `contactDetails.ts` က single source of truth။
- Channel list မရှိရင် public channel အားလုံး ပြ။
- Handoff reason တစ်ခုချင်းစီကို i18n key နဲ့ ချိတ်။

---

## 15. Admin Side

### 15.1 Backend `AdminSupportController`

- `index()` — conversation list, customer/date filter, pagination။
- `show()` — transcript + messages (structured JSON ကို plain answer အဖြစ် ဖော်)။
- `destroy()` — sidecar + SDK conversation + messages ကို transaction အတွင်း ဖျက်၊ audit log `support.conversation.deleted` ရေး။
- `usage()` — cost guard summary။

### 15.2 Frontend

- `SupportConversationsPage` — list, filter, usage panel။
- `SupportConversationDetailPage` — transcript, delete confirm။
- `supportAdminApi.ts` — API wrapper။

Admin က read-only + audited delete သာ။ AI နဲ့ စကားပြောတဲ့နေရာမှာ admin က ပါဝင် chat မလုပ်နိုင်ပါ။

---

## 16. Config နှင့် Settings

### 16.1 `config/ai.php`

- default provider: `deepseek`
- key: `DEEPSEEK_API_KEY`

### 16.2 `config/ai_support.php`

| Key | Default |
|---|---|
| `model` | `deepseek-flash` |
| `thinking` | `true` |
| `timeout` | 60 |
| `connect_timeout` | 20 |
| `max_tokens` | 1000 |
| `max_steps` | 4 |
| `monthly_budget_usd` | 2.00 |
| `daily_message_limit` | 30 |
| `hourly_ip_limit` | 20 |
| `retention_days` | 90 |
| `message_max_length` | 1000 |
| `product_limit` | 5 |
| `similar_product_limit` | 3 |
| `suggestion_limit` | 4 |
| `tool_result_max_bytes` | 2048 |
| `answer_max_length` | 900 |

နောက်ထပ် `search_aliases`, `similar_search_terms`, `prices.peak`, `prices.off_peak`, `peak_windows_utc`, `peak_days`, `peak_excluded_dates` လည်း ပါ။

`support:cost:recalculate` ကို သမိုင်းဝင် cost ပြန်တွက်ချင်တဲ့အခါ သုံးနိုင်ပါတယ်:

```bash
php artisan support:cost:recalculate --from=2026-12-01 --to=2026-12-08
```

### 16.3 Settings

- `ai_support_enabled` — public, default `0` (off)။
- `ai_support_daily_message_limit` — private, super-admin only, default 30။
- `ai_support_api_key` — private, super-admin only, `is_secret = true`။ Value ကို `Crypt::encryptString()` နဲ့ သိမ်းပြီး API response/audit log မှာ mask လုပ်တယ်။ Empty ဖြစ်ရင် `.env` ရဲ့ `DEEPSEEK_API_KEY` ကို fallback သုံးတယ်။
- `ai_support_model` — private, super-admin only, default `deepseek-flash`။ Allowlist က `deepseek-flash`, `deepseek-v4-pro`။

Feature ကို admin enable လုပ်မှ widget ပေါ်လာမယ်။ Admin → Master Settings → AI Support ကနေ key နဲ့ model ကို ပြောင်းနိုင်တယ်။ “Test saved key” ခလုတ်က DeepSeek balance endpoint ကို ခေါ်ပြီး key ကို စစ်တယ် (token cost မကုန်ဘူး)။

---

## 17. Security / Privacy Logic

ဒီ design မှာ အဓိက ကာကွယ်ချက်တွေ:

1. **Customer identity** — Sanctum token ကနေသာ ယူ။ Request input ကို မယုံ။
2. **Visitor token** — SHA-256 hash သာ သိမ်း။
3. **Identity rotation** — guest ↔ login ↔ အခြား account ပြောင်းရင် token/conversation အသစ်။
4. **Tool least privilege** — read-only ၅ ခု။ Write action မရှိ။
5. **Customer-scoped tools** — အခြားသူ data ကို `not_found` ပြန်၊ enumeration မရ။
6. **Sensitive data မပေး** — wholesale price, exact stock, supplier note, PII, service fee % မပါ။
7. **Prompt injection** — allow-listed page key, quoted customer text, delimited tool data, output allowlist။
8. **Output sanitization** — HTML/URL ဖျက်၊ product id ကို DB နဲ့ ပြန်စစ်။
9. **Rate limit + cost cap** — abuse နှင့် budget ကာကွယ်။
10. **Retention** — 90 ရက်နောက် purge။
11. **No message logging** — log မှာ message content မရေး။

---

## 18. Tests

### Backend

- `SupportToolsTest` — tool validation, product visibility, supplier display, prompt context။
- `SupportOrderToolTest` — order lookup authorization။
- `SupportEndpointsTest` — session, message, error contract, limits, admin။
- `SupportRetentionTest` — purge boundary။

### Frontend

- `supportApi.test.ts`
- `supportChatState.test.ts`
- `supportTurn.test.ts`
- `supportPageContext.test.ts`
- `SupportPanel.test.tsx`
- `supportChannels.test.ts`

ဒါတွေက network မလိုဘဲ mock/fake နဲ့ logic ကို စမ်းသပ်ထားတယ်။

---

## 19. သတိထားရမယ့် ကွာခြားချက်များ

Task document (`tasks/17-ai-support.md`) နှင့် လက်ရှိ code မှာ အနည်းငယ် ကွာတာတွေ ရှိပါတယ်:

| အချက် | Doc | Code |
|---|---|---|
| Timeout | 30s | 60s |
| Max tokens | 400 | 1000 |
| Max steps | 3 | 4 |
| Provider failure response | 200 + `handoff provider_error` | 503 `provider_unavailable` |
| Per-conversation cap | 30 messages | မရှိ (daily cap သာ) |

ဒါကြောင့် လက်ရှိ behavior ကို သိချင်ရင် code ကို အခြေခံပါ။ Doc က design intent အနေနဲ့ ဖတ်ပါ။

---

## 20. အကျဉ်းချုပ်

ဒီ AI agent ရဲ့ အဓိက logic က:

- **DeepSeek model** ကို **read-only tools** ၅ ခုနဲ့ ချိတ်ထားတယ်။
- Model က ကိုယ်ပိုင် knowledge မသုံးရဘဲ **tool result + business facts** ကနေသာ ဖြေတယ်။
- Product link/URL ကို server က ပြန်တည်ဆောက်တယ်။
- Customer data ကို Sanctum token နဲ့သာ scope လုပ်တယ်။
- Token/identity rotation က shared browser data leak ကို ကာကွယ်တယ်။
- Cost, rate limit, retention, output sanitization, audit စတဲ့ guardrail တွေ ပါတယ်။
- Frontend က pure state machine + API layer + hook နဲ့ တည်ဆောက်ထားလို့ retry, history restore, handoff, limit state တွေကို တိကျစွာ ထိန်းနိုင်တယ်။

---

*Generated for the CoSupply project — AI Support Chat feature.*
