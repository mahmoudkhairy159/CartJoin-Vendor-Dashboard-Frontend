# Vendor Dashboard — frontend implementation plan

This file was created during the 2026-09-20 design audit to give the repo the open-questions
register the other two dashboards have. It is **not** a full plan document yet: §1–§13 and
§15–§16 are placeholders to be filled if and when this app needs them. §14 is live and is
the part that matters today.

See `README.md` in this folder for the conventions, and
[`features/ui-ux-polish.md`](features/ui-ux-polish.md) for the audit itself.

## 14. Open questions and verified backend gaps

Every row was verified by opening the named file in the sibling checkout
`../Laravel-Multitenancy-Ecommerce-Single-DB`. Nothing here is inferred from the frontend
alone. All proposed changes are **additive read-path** changes unless marked otherwise.

Status key: **OPEN** = needs a backend change · **ASK** = needs a product decision ·
**BLOCKED** = would need a migration or a breaking change, not proposed ·
**CLOSED** = resolved, with the change noted inline.

**13 of the 40 gaps are now closed**, all additive to the `vendor-api` guard — no migration,
no changed or removed key, no envelope change:

- *Money*: VD-1 currency embeds, VD-2 vendor-scoped order totals, VD-3 the refund list's item
  load, VD-4 invoice totals, VD-18 `transfer_reference`.
- *Filters & routes*: VD-6 the invoice list's dropped filters, VD-9 inventory's dropped
  filters and `per_page`, VD-15 `GET /invoices/{id}`, VD-17 invoice line ids, VD-22 the
  inventory adjustments index.
- *Reviews*: VD-27, VD-28, VD-29.

See [`features/ui-ux-polish.md`](features/ui-ux-polish.md) → Waves 3 and 4 for what changed,
plus three defects found while doing it: a per-unit tax bug that would have under-counted
vendor tax, a 500 on every successful inventory-adjustment POST, and a `hasVendorResponse()`
that counted tenant store-replies as the vendor's own.

Two items need **your decision** rather than more work: the missing
`inventory.adjustments.show` ACL key (VD-22's gating), and whether to add the one-shot guard
on `answer` (VD-30) — a behaviour change, so it was not made unilaterally.

### Money and totals

| # | Question / gap | Verified in | Status |
|---|---|---|---|
| VD-1 | **No currency code on any vendor resource.** Every money figure in the app is currency-less by construction: the only currency data on the vendor guard is a bare `currency_id` (7 occurrences). `MoneyPipe`'s `currencyCode` parameter consequently has zero call sites | `Vendor/Commission/OrderItemCommissionResource.php:23`, `Vendor/Order/OrderResource.php:42`, `Vendor/Refund/RefundResource.php:30`, `Vendor/Payout/PayoutResource.php:22`, `Vendor/Settlement/SettlementResource.php:20` + 2 more | **CLOSED** — currency embed + eager-loads on Order/Refund/Settlement/SettlementLine/Payout |
| VD-2 | **No vendor-scoped order total.** `OrderResource` ships the whole multi-vendor order's `subtotal/discount/tax/shipping/grand_total` while `items` is vendor-constrained, so a vendor reading their payout off the displayed total will misread it. In-repo precedent exists: `RefundResource.php:34-41` computes `vendor_amount` with `bcadd` over the vendor's own lines | `Vendor/Order/OrderResource.php:36-41,:53` | **CLOSED** — additive vendor_subtotal/discount/tax/total via bcmath; both scopes labelled in the UI |
| VD-3 | `vendor_amount` on refunds is computed only `whenLoaded('items')`, and the index does not load them — so the refund list's money column can never populate | `Vendor/Refund/RefundResource.php:34` | **CLOSED** — whole-page collection load (was one query per row) |
| VD-4 | **No totals on the vendor invoice resource** — no `subtotal`, `tax_total`, `grand_total`, `due_at`, `paid_at`. Note the nuance: what this UI needs is a *vendor-scoped* line subtotal, optionally plus the invoice grand total labelled as such | `Vendor/Invoice/BaseInvoiceResource.php:21-43` | **CLOSED** — vendor_line_subtotal (bcmath) + invoice_grand_total labelled as the whole invoice, plus due_at/paid_at |
| VD-5 | `MoneyPipe` does `Number(raw)` with `maximumFractionDigits: 2`, a float round-trip on a DECIMAL. No client-side money *arithmetic* exists anywhere, so this is formatting only — but Admin deliberately prints DECIMALs verbatim with the ISO code instead | `shared/pipes/money.pipe.ts:54-58`; Admin `invoice-detail.component.ts:405-413` | **ASK** — align on one convention |

### Filters, sorting and pagination

| # | Question / gap | Verified in | Status |
|---|---|---|---|
| VD-6 | **`InvoiceRepository::listForVendor` accepts `$filters` and silently drops it** — no `->filter()`, `->latest()` hardcoded. The invoice list's status filter, search and date range are inert server-side even though `InvoiceFilter` implements all of them | `Invoice/App/Repositories/InvoiceRepository.php:122-128`; `InvoiceFilter.php:11,36,41,46,51` | **CLOSED** — listForVendor now applies ->filter(), scoping preserved |
| VD-7 | **No `sortBy`/`sortDirection` honoured on any vendor list controller** — `orderByDesc('created_at')` / `->latest()` is hardcoded in every one. No list in the app is sortable | `Vendor/CommissionController.php:51`, `CommissionAdjustmentController.php:42`, `ReviewRepository.php:158`, `ProductQuestionRepository.php:89`, `InvoiceRepository.php:126` | **OPEN** |
| VD-8 | `ProductController::indexFilters` whitelists only `search,status,type,brandId,categoryId`, dropping `sort`, `published`, `isFeatured`, `inStock`, `minPrice`/`maxPrice`, `dateRange` — all implemented on `ProductFilter` | `Vendor/ProductController.php:84`; `ProductFilter.php:59,67,88,93,103,112,137` | **OPEN** |
| VD-9 | `InventoryBalanceController::index` whitelists only `search,variantId,locationId,lowStock`, dropping `productId` and `dateRange` that the filter implements; it also reads `perPage` while every other vendor controller reads `per_page` | `Vendor/InventoryBalanceController.php:36,:44`; `InventoryBalanceFilter.php:60,:69` | **CLOSED** — productId + dateRange whitelisted; per_page accepted (perPage still honoured) |
| VD-10 | `ShipmentService::listForVendor` hardcodes `->paginate(15)`; no `per_page` reaches it. `ShipmentFilter` has no `carrier`/`trackingNumber` and there is no sort | `Shipping/App/Services/ShipmentService.php:111-123`; `Vendor/ShipmentController.php:89` | **OPEN** |
| VD-11 | `RefundFilter` has no `vendorId`, no `dateRange` and no `amountRange` — the refund list cannot be narrowed to a period | `Refund/App/Filters/RefundFilter.php:13,33,38,43,48` | **OPEN** |
| VD-12 | Vendor Tax index accepts only `per_page` and hardcodes `isActive => 1`; FAQs are the same shape | `Vendor/TaxController.php:44-53`; `Vendor/FaqController.php:53-60` | **ASK** — or accept client-side filtering |
| VD-13 | **Three different pagination envelope shapes** across the vendor surface: `pagination{…from,to}` (Invoice, Shipping), `pagination{…count,total_pages}` (Inventory), `meta{…}` (Commission). The frontend must special-case all three | `InvoiceCollection.php`, `ShipmentCollection.php`, `InventoryBalanceCollection.php`, `OrderItemCommissionCollection.php` | **OPEN** — normalise |
| VD-14 | **No aggregate/count fields in any vendor list envelope**, so `app-entity-card [count]` can only show a row count and `app-stat-card` appears on zero lists. Wanted (server-side bcmath strings, filter-aware, in the envelope meta): commission sums and take-rate, signed adjustment totals, settlement net/unpaid/carry-forward, payout paid/pending/failed, invoice invoiced/outstanding/overdue, inventory on-hand/reserved/low-stock | the six vendor `*Collection.php` files | **OPEN** |

### Missing routes and fields

| # | Question / gap | Verified in | Status |
|---|---|---|---|
| VD-15 | **No `GET /invoices/{id}`** on the vendor guard — index is the only route, which is why the UI is a dialog. `InvoiceRepository::findForVendor` **already exists and is correct**, so the route is nearly free | `Invoice/routes/vendor-api.php:23-25`; repo method at `:130-136` | **CLOSED** — GET /invoices/{id} added, gated on the existing invoices.show key |
| VD-16 | No invoice PDF route on the vendor guard, so there is no download affordance | `Invoice/routes/vendor-api.php` | **OPEN** |
| VD-17 | No `id` on a vendor invoice item (`sku,name,quantity,unit_price,line_total` only), which is why line tracking must fall back to a positional key | `Vendor/Invoice/BaseInvoiceResource.php:36-42` | **CLOSED** — item id emitted; lines now tracked by identity |
| VD-18 | `transfer_reference` is absent from the vendor `PayoutResource` though present on the Admin and Tenant ones — it is the field a vendor needs to match a bank deposit | Vendor `:17-30` vs Admin `:25`, Tenant `:31` | **CLOSED** — exposed and surfaced on payout detail |
| VD-19 | No `failure_reason`/`held_reason` on the vendor payout resource though `FAILED`/`HELD` are live states, so a failed payout shows a red chip and nothing else | `Vendor/Payout/PayoutResource.php:17-30` | **ASK** — the docblock says the omission is intentional |
| VD-20 | **Rejected vendor documents carry no reason** — the vendor sees "Rejected" with no explanation and no remediation path | `Vendor/VendorDocument/VendorDocumentResource.php:18-27` | **OPEN** |
| VD-21 | No destination address on the vendor `ShipmentResource`; the vendor must open the order to find where to send the parcel | `Vendor/Shipment/ShipmentResource.php` | **OPEN** |
| VD-22 | **No `GET /inventory/adjustments`** — `store` only. A vendor posts an adjustment and can never see the movement it caused. `InventoryAdjustmentFilter` exists and is unused | `Inventory/routes/vendor-api.php:15-18` | **CLOSED** — read-only GET /inventory/adjustments, items redacted to the vendor own variants |
| VD-23 | **No vendor variant lookup and no variant write route**, which is why the stock-adjustment form has a raw `variant_id` number box and a product with no variant row can never get a price | `Product/routes/vendor-api.php:17-27` | **OPEN** |
| VD-24 | No shipping-providers or shipping-methods lookup on the vendor guard, so two dialogs render raw numeric id inputs. Names *do* exist on reads (`ShipmentResource` embeds `shipping_method {id,name}`) — there is just no list source for a picker | `ShippingProvider/routes/vendor-api.php:19-28`; `Shipping/routes/vendor-api.php:16-27` | **OPEN** |
| VD-25 | No label delete/void route — a vendor can upload a wrong shipping label and never remove it | `ShippingProvider/routes/vendor-api.php:26-27` | **OPEN** |
| VD-26 | The settlement export 202 carries a message only — no job id, no status route, no download route. The job dispatch itself is correct, and `app-export-button` already has an async branch waiting for it | `Vendor/SettlementController.php:93-103`; routes `:23` | **OPEN** — do **not** file as "make it async"; it already is |

### Reviews, questions, notifications, config

| # | Question / gap | Verified in | Status |
|---|---|---|---|
| VD-27 | `ReviewRepository::listForVendor` has no `->with(['responses','product'])` and `ReviewFilter` has no `hasResponse`/`unanswered`/`vendorId` — so the review list cannot show "replied / awaiting reply", which is the vendor's entire job on that screen | `Review/App/Repositories/ReviewRepository.php:154-160`; `ReviewFilter.php` | **CLOSED** — responses/product eager-loaded, hasResponse filter, has_vendor_response flag (VendorAdmin replies only) |
| VD-28 | `ProductQuestionRepository::listForVendor` has no `->with('answers')`, and its filter has no unanswered filter and no date range | `ProductQuestionRepository.php:85-91`; `ProductQuestionFilter.php` | **CLOSED** — answers/product eager-loaded, hasAnswer filter, has_answer flag |
| VD-29 | The vendor review/question surface **reuses the storefront `Resources\User\Review\*` classes**, so `replier_type` is a raw PHP class string, `responder_type/responder_id` is an unresolvable morph, and there is no `is_own_vendor` flag — the UI cannot say who replied | `Vendor/ReviewResponseController.php:14-15,:53`; `Vendor/ProductAnswerController.php:13-14,:52` | **CLOSED** — Vendor review resources added as a strict superset of the storefront ones |
| VD-30 | **No server-side one-shot guard on `answer`** — the UI simulates it on `answers().length > 0`, so a second answer from another tab succeeds silently and renders two indistinguishable answers | `ProductAnswerController.php:57-83` | **OPEN** — correctness, not cosmetics |
| VD-31 | `respond` and `answer` return only `{id}`, forcing a full re-read | `ReviewResponseController.php:86-90`; `ProductAnswerController.php:78-82` | **OPEN** |
| VD-32 | Vendor notification filters are four keys with nothing sortable and no `createdAtRange`, which the admin guard has | `notifications/models/notification-filters.model.ts:8-21` | **OPEN** |
| VD-33 | No PATCH for notification topic channels — every checkbox tick re-POSTs a full subscribe (write + double re-read), which is why the preferences screen locks while one row is in flight | `notification-preferences.component.ts:156-160` | **OPEN** |
| VD-34 | Vendor `GET configs` strips registry metadata (`validation`, `section`, `key`, `display_name`), so the page cannot group by section, choose a control by type, or label a row with anything but the raw backend key, and booleans print as `0`/`1` | vendor path calls `getWebClientConfigs()`; `core-config/models/core-config.model.ts:10-13` | **OPEN** |
| VD-35 | Colours accept `title`/`code` filters only — `search` is silently dropped server-side, yet the frontend service serialises it. A search box wired to it would appear to work and return unfiltered results | Admin `core-config.md:438-442`; `ColorsApiService.list()` | **OPEN** |
| VD-36 | `GET /vendor/tenant-workspaces` returns approved rows only, so the no-workspace screen cannot distinguish "never applied" from "pending approval", and `TenantWorkspaceResource.status` is dead — it can only ever hold the approved value | `core/auth/workspaces-api.service.ts:8-18` | **OPEN** |
| VD-37 | Report metric keys have no labels; the payload is per-type and undocumented, which is why the UI can only de-snake the key | `report-view.component.ts:66-69` | **OPEN** |
| VD-38 | **`import-templates` is a dead feature on the vendor guard**: no vendor route exists and `import-templates.show` appears only in `acl.php`/`tenant_acl.php`, never a vendor ACL — hence a hand-cast `as PermissionKey` in the frontend, which the standards forbid | `import-templates.permissions.ts:9`; `Modules/Core/routes/` | **ASK** — add a vendor route + key, or delete the folder |

### Relationship-navigation gaps

Tracked in [`features/relationship-navigation.md`](features/relationship-navigation.md)
rather than duplicated here.

### Blocked (not proposed)

| # | Gap | Why |
|---|---|---|
| VD-39 | Vendor documents have no uploader | `vendor_documents` has no `uploaded_by_*` columns — a migration, not an additive change |
| VD-40 | Notification subject linking | No morph column found on the resource; the notifications table needs reading before anything is proposed |
