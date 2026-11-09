# App-wide design audit and visual overhaul

## Vendor dashboard follow-up

This audit used the Tenant and Admin dashboard changes as its baseline. It
covered catalog, orders, inventory, fulfillment, returns, refunds, finance,
reviews, team management, reports, notifications, reference data, and settings.

- Workspace switching leaves the current screen before changing scope.
  Canceling the unsaved-changes dialog preserves both the form and workspace.
- Session endpoints supply the actor's own grants. Restricted staff land on an
  accessible page, and configuration and FAQ views request only permitted data.
  The Review API enforces the same read and response grants as the dashboard.
- Staff invitations and invoice details have working routes. Invoice details
  load the scoped record and link to the vendor's child order and products.
- Product forms omit generated slugs, show SKU validation at the field, and
  preserve dimension and sort order changes when editing. Gallery uploads keep
  the selected categories in the same multipart request.
- The compact header keeps account controls accessible. Shared translated
  fields use one label, and shared detail headers show the record ID.
  Related cell links remain independent of row navigation.

## Original audit

Status: **frontend waves complete** (audited and implemented 2026-09-20). The backend
adjustments the audit identified are catalogued in
[`../frontend-implementation-plan.md`](../frontend-implementation-plan.md) §14 and are **not**
yet implemented — no backend file was changed in this pass.

This is a presentation pass. Existing templates, signals, permissions, navigation, form
contracts and services remain the implementation to reuse — no parallel components, no
second styling framework.

## The reference

The **Admin Dashboard** (`../Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend`) is
the finished Tagus port and the visual source of truth for this app. Its own audit record
lives at `admin-dashboard-frontend-documentation/features/ui-ux-polish.md` (findings
A1–A12). There is no `/tagus` checkout in this repo.

## Audit (2026-09-20)

Inventory: 23 route files, 73 page components across 27 feature folders, 47 shared
components, 13 style partials, 42 feature SCSS files.

### The premise had to be corrected

This repo was cloned from the Tenant dashboard's tooling *after* the Admin's token and
motion cleanup, so it inherited most of it. Measured at audit time, across `src/app`:

| Metric | Vendor | Meaning |
|---|---|---|
| Raw hex literals in feature SCSS | **0** | A1 already landed (Admin still carries 4) |
| Per-file `body.dark-theme` blocks | **0** | A1 already landed |
| `transition: all` | **0** | A8 already landed |
| Tagus `var(--transition)` (500 ms) | **0** in `src/app` | A8 already landed |
| `track $index` on identity rows | **1** | `reports/report-view` only |
| Client-side money arithmetic | **0** | money-as-string holds |

The vendor is also **ahead of Admin** on roughly twenty shared components — a `[loading]`
state on `app-action-button`, `aria-describedby` wiring on `avatar-field` /
`entity-select` / `time-field` / `working-hours-editor`, an invalid-locale auto-switch in
`translatable-input`, a `fullscreen` input on `error-page`, and a `list-page` scaffold that
Admin does not have at all (Admin hand-rolls state switches in 96 files). Those should flow
Vendor → Admin, not the reverse.

`src/styles/_rtl.scss` additionally **fixes two glyph mirrors that are still wrong in
Admin** (`ri-arrow-left-line` and `ri-arrow-left-s-line`) and guards them with
`rtl-glyph-mirrors.spec.ts`. Worth reporting upstream.

### What was actually wrong

| # | Finding | Evidence |
|---|---|---|
| V1 | **Teal brand leakage.** 32 hard-coded teal literals (`#14b8a6`, `rgba(20,184,166,…)`) survived the re-hue to the amber brand (`--appAccentFillColor: #b45309`). Being literals, they followed neither the token nor dark mode. Worst: all four `mdc-switch` selected-track colours, so **every toggle in the app was teal** | `_ui-kit.scss:499,508,854,1156-1159,1480,1653`, `_overlays.scss` ×7, `_sidebar.scss:192,196,271`, `styles.scss` ×6, plus `import-dialog` ×3 and `avatar-field` ×1 |
| V2 | **7 semantic tokens missing**, so `app-status-chip` had 5 tones against Admin's 8. Every non-boolean vendor lifecycle enum — order processing/shipped, shipment, return, payout — collapsed onto one hue across 64 call sites. The A3 defect, unfixed for workflow enums | `_tokens.scss`; `status-chip.component.ts:13` |
| V3 | **No Arabic typography at all.** `--headingFontFamily` was Fraunces, which ships no Arabic glyphs, and Latin letter-spacing was applied to a connected script. The app otherwise fully supports RTL | `styles.scss:35-38`; Admin has an `--appFontArabic` system |
| V4 | **No table interaction layer.** No row-hover tint anywhere in the app; clickable rows visually identical to static ones; no container focus ring on form fields | `_motion.scss` (~51 lines short of Admin), `_form.scss:74-87` |
| V5 | **`list-page` adopted by 4 of ~28 list surfaces** although `CODING-STANDARDS.md` makes it mandatory. 15 commerce lists hand-roll the identical five-way branch, with ~10 duplicated `.is-refreshing` SCSS rules | every list under `features/` |
| V6 | **7 raw `<table>` blocks** (A6 unfinished) and **9 form-level errors using the field-error class** (A9 unfinished). Admin has zero of each | see per-item list below |
| V7 | **`select-workspace` renders raw OS buttons.** `class="tagus"` on bare `<button>` elements; no bare `.tagus` rule exists — it is only declared nested under Material button classes | `select-workspace.component.ts:30-34,50` vs `_ui-kit.scss:178,211,218` |
| V8 | **Workspace switcher**: hover `#f8fafc` → white-on-light text in dark mode; 40 px rows; `var(--transition)` 500 ms; not `mat-menu-item`, so no arrow-key navigation; active row marked only by an `aria-hidden` icon | `styles.scss:511,528,529,553`; `header.component.ts:172-183` |
| V9 | **The dashboard renders every metric twice** — four `app-stat-card`s and then the same four values as four tiles — duplicates the page `<h1>`, declares a permission gate it never uses, and has no links out | `dashboard.component.html:53-81` vs `:86-169` |
| V10 | **Address form asks the user to type numeric database IDs** for country/state/city, while `geo-cascade` already ships in the repo | `address-form-dialog.component.html:39-71` |
| V11 | **A role's permissions render as raw backend keys** in a `<ul>` whose class has no style rule, while `permission-matrix` with `readOnly` already ships | `vendor-role-detail.component.ts:96-103` |
| V12 | Crashes and functional bugs: FAQ duplicate `@for` key (NG0955), a required signal input read in a constructor (NG0950), account deletion with no `next` arm, an invoice `track` collision, a leaked subscription | see Wave 1 |

Not defects, verified and deliberately left alone: the absent `chart` component (no
charting dependency in this app), the documents tab having no edit/delete (the controller
really is `index/store/show` only), `shipping-labels` being unrouted (matches the nested
backend route), and the teal in `--appPositiveSoftColor` / `--aareRiverColor` (shared
positive-status convention, identical in Admin).

### Audit claims that proved false

Recorded because they cost verification time and should not be re-filed:

- "Six detail headers render plain-text subtitles" — all six already had `[subtitleReference]`.
- "The A2 destructive-red fix is missing" — `_overlays.scss:252-261` already had it and both
  dialogs already bound the class.
- "Port Admin's middle-click row handling" — Admin has no middle-click handling.
- "Admin's `.dot-btn` 44 px rule is the precedent" — Admin's `.dot-btn` is also 30×30.
- "Clickable rows have no affordance" — `data-table` already gave them a cursor and hover
  tint, component-scoped.

## Wave 1 — design-system foundation (landed)

**Tokens and brand.** Added the 7 missing semantic tokens (`--appInfo*`, `--appProgress*`,
`--appCaution*`, `--appHoverSurfaceColor`) in both themes, plus dark `--infoColor`.
`--appHoverSurfaceColor` deliberately deviates from Admin's cobalt literal and uses the
vendor amber — porting Admin's value verbatim would have injected the exact brand leak V1
exists to remove. All 32 teal literals retokenised; `_tokens.scss:200,203` and
`styles.scss:50` left teal on purpose (positive-status, not brand). A handful of uppercase
`#14B8A6` literals remain in `styles.scss` — follow-up.

**status-chip** gained `info` / `progress` / `caution`, with the component's first spec.

**Arabic typography.** `--appFontArabic` added, with the `html[lang='ar'] /
html:has(body.rtl-enabled)` stack switch and the Arabic metrics block (line-height 1.7,
`letter-spacing: 0 !important`, heading line-height 1.45). The stacks are re-pointed on
`<html>`, not `<body>`, because `_ui-kit.scss` declares the Material font tokens on `html`
and a `var()` resolves where it is declared. `@fontsource/ibm-plex-sans-arabic@5.3.0` added
to `package.json` and its four weights wired into `angular.json`, matching Admin.

**Motion and focus.** Ported the row-hover tint, the clickable-row reading-edge affordance
with its RTL mirror, and the inner-control `:focus-visible` suppression into `_motion.scss`;
ported the container focus halo into `_form.scss` and folded the vendor's home-grown
`outline` stand-in into it so fields are not double-ringed. The ported class name was
adapted to the vendor's real `app-datatable__row--clickable` (Admin's `--link` would have
been dead CSS).

**Overlays.** The workspace-switcher block moved from `styles.scss` into `_overlays.scss`
where `CODING-STANDARDS.md` requires overlay styling to live, fixing the dark-mode hover,
the 40 px row height, the 500 ms transition and the untokenised radius/shadow on the way.

**Utilities.** Defined `.gap-8` and `.gap-25` (referenced in two templates, previously
rendering at zero gap). Raised `.dot-btn` — the row-action button on every table — to a
44×44 hit area via Material's own touch-target span, leaving the 30×30 visual dot alone.

**data-table** regained the text-selection guard, ctrl/cmd-click-to-new-tab, and
`.mat-mdc-select` / `app-entity-link` / `[mat-menu-trigger]` in its interactive selector —
ported *into* the vendor's derived `rowCommands()` rather than replacing it, since the
vendor's permission-checked derivation is better than Admin's configured `rowLink`.

**i18n correctness.** `{{ a ?? 'key' | translate }}` parses as `a ?? ('key' | translate)`,
so a host-supplied label rendered untranslated. Fixed at all 6 sites after confirming every
call site passes a key (and that `catalogue.spec.ts` already validates them as keys).

**Crashes and functional bugs.** FAQ groups now track the bucket key, so an orphaned
category and the uncategorized bucket no longer collide (NG0955); the FAQ page also falls
back to the embedded `faq_category.name` and surfaces the degradation instead of silently
filing everything under "Uncategorized". `shipment-label-list` moved its required-input read
out of the constructor (NG0950, confirmed not refuted). Account deletion now logs out,
toasts and redirects instead of leaving the user on a dead page. Invoice lines track
`sku + index` with a comment on why. Two leaked subscriptions fixed.

**Navigation guard spec.** `nav.config.spec.ts` asserted every routed nav entry carries a
key from `PERMISSION_KEYS`. `/taxes` is deliberately ungated (`Modules/Tax` ships no
`config/vendor_acl.php`) and `/store-configuration` is gated on a
`REFERENCE_SURFACE_PERMISSION_KEYS` key, so the assertion was wrong twice over. Added
`/taxes` to the documented `UNGATED_ROUTES` allow-list with its backend justification, and
widened the membership check to span both catalogues.

## Wave 2 — the worst screens (landed)

**Workspace flow (V7, V8).** `select-workspace` rebuilt: the inert `class="tagus"` on bare
buttons is gone, rows are tokenised 60 px targets with a reserved 40 px avatar slot and an
initials fallback on logo error, and the screen now has real loading / error / empty
branches driven by a fetch it owns (`AuthService.restore()` swallows a failed boot fetch into
`setWorkspaces([])`, so a direct hit genuinely had nothing to show). Sign-out is a quiet
tertiary action with a busy state. `no-workspace` got the same treatment plus honest copy:
`GET /vendor/tenant-workspaces` returns approved rows only, so it no longer implies a pending
application exists, and it gained a "Check again" action because approval happens server-side
with nothing pushed to the client.

The header switcher's rows are now `mat-menu-item` with `role="menuitemradio"` and
`aria-checked` (so arrow-key navigation works and the active workspace is announced), with
in-menu loading / error+retry / empty states and a toast on switch. The
`--workspace-menu-width` leak on `documentElement` is cleaned up on destroy.

Two finds worth recording. **`(menuOpened)` was bound on `<mat-menu>`, but that output
belongs to `MatMenuTrigger`** — it was a silent DOM listener that never fired, so the width
handler had never run in production and the panel always used its 220 px fallback. And
`mat-select` ignores `[attr.aria-label]` because its own host binding overwrites it; the
component `@Input()` must be used.

**Dashboard (V9).** Reduced to one Tagus KPI row — the duplicate tile block is gone, so no
figure appears twice. The duplicated `<h1>` is replaced by a greeting + `generated_at` +
the **active workspace** the figures are scoped to (widgets are cached for up to 5 minutes,
so a "fresh" screen can be stale). `dashboard.show` now actually gates the controls and the
widget block. Four permission-gated drill-throughs were added; a fifth was **rejected** —
`open_orders` spans three statuses and the filter spec is single-valued, so a link would
land the reader on a list that doesn't add up to the number they clicked. Each figure now
states its own basis instead of one shared period subtitle that was true for only one of
them. Also corrected a copy bug: `product_review` counts *the vendor's own products under
review*, not customer reviews, and was labelled "Product reviews" in both locales.

**Vendor profile (V10).** Country/state/city are now `app-geo-cascade` instead of three
`<input type="number">` — the vendor no longer types database IDs — and those fields gained
error slots for free, since `app-entity-select` already renders them. The shell is wrapped in
`app-detail-page` + `app-detail-header`, so the vendor finally sees their own store name,
logo, slug, email and active status; all five were already on the wire and dropped. Documents
gained a formatted timestamp, a guarded preview link, a type chip, and stated upload limits.

**Staff & roles (V11).** Role permissions render through `app-permission-matrix [readOnly]`
instead of raw backend keys in an unstyled `<ul>`. Both lists adopted `list-page`, so a search
with no hits no longer says "No roles yet" and offers **Create role**. Ten invisible
validation rows were wired on the staff form, and two inert `<label for>`/`mat-select`
associations were replaced with real accessible names.

**A6/A9 debt (V6) — both now at zero.** Seven raw tables migrated to `app-data-table`
(orders, settlements ×2, returns ×2, refunds, reports) plus the invoice details dialog, which
had fallen between owners. Nine bespoke form-level error paragraphs became `app-alert`.

Two backlog items were **refuted on inspection** rather than implemented:

- "The shipment event form offers every status on a terminal shipment, guaranteeing a 422" —
  `Modules/Shipping` ships **no transition map at all**; the service assigns the status
  unconditionally and the request validates only `Rule::in(ShipmentStatus::values())`.
  Narrowing the list would have invented a client-only rule and blocked legitimate
  corrections. The *real* guaranteed 422 was a default "leave status unchanged" option that
  submitted no `status` against a `required` rule; that option was removed instead.
- "The inspect form has no error surface" — it did toast via `createConfirmAction`. The real
  defect was that a 422 keyed `items.N.<field>` never reached the controls, which is what was
  fixed.

Also fixed along the way: `dateRange` was declared in the order filter spec and passed by the
list controller but silently dropped because `OrderListQuery` had no such field; settlement
`source_type`/`source_id` were on the wire but rendered nowhere and are now a linked Source
column; and a `focusFirstInvalidControl` / `app-alert` focus collision in the product form.

**A test rule bug.** `catalogue.spec.ts` flagged `returns.inspect.fields.lineFieldLabel` as
untranslated English because its Arabic value equals its English one — but the string is
`"{{field}} — {{line}}"`, pure placeholders with nothing to translate. The rule's 4+ Latin
letter heuristic was matching the *placeholder identifiers*. It now strips `{{…}}` first.

## Wave 3 — backend adjustments (partially landed)

All changes are **additive** to the `vendor-api` guard: new resource fields and new
eager-loads only. No migration, no changed or removed key, no changed envelope. Every new
field follows an existing in-repo precedent rather than a new pattern — the currency embed
copies `Order/.../Admin/Order/OrderResource.php:51-57`, the bcmath sums copy
`Refund/.../Vendor/Refund/RefundResource.php:34-41`.

**Money (VD-1, VD-2, VD-3, VD-18).** `currency {id, name, code, symbol}` now embeds on the
vendor Order, Refund, Settlement, SettlementLine and Payout resources, each with the
eager-load that makes `whenLoaded` actually resolve — an embed nobody loads is dead code,
and two of them were initially added without one. `transfer_reference` is exposed on the
vendor payout resource (it was already on the Admin and Tenant ones); it identifies the
transfer rather than the destination account, so it does not weaken the destination masking
the resource performs. The vendor refund list's per-row `each(loadVendorItems)` became a
single collection load — 2 queries per page instead of 16.

`OrderResource` gained vendor-scoped totals — `vendor_subtotal`, `vendor_discount_total`,
`vendor_tax_total`, `vendor_total` — computed with bcmath over the vendor's own `items`.
The whole-order fields are untouched and both ship side by side, because they answer
different questions and do not reconcile: `vendor_total` is Σ(`line_total`), which is
tax-inclusive but excludes order-level shipping, coupon and loyalty.

**A correctness bug caught during review.** The first draft of `vendor_tax_total` summed
`tax_amount` directly, with a comment asserting it was "already the whole line's tax". It is
not: `order_items.tax_amount` is a **per-unit** figure. Three independent places in the
backend say so — `Invoice/.../CheckoutService.php:334` documents it, `:438` multiplies it by
quantity to reach the order tax, and `Refund/.../RefundService.php:56` states it outright.
Summed unmultiplied it under-counted tax on every line with quantity > 1. Now
Σ(`tax_amount` × `quantity`), matching `CheckoutService:437-439` exactly.

**Frontend integration.** Order detail now renders two separately labelled totals blocks —
the vendor's share and the whole order — with a notice explaining why they differ; the
vendor block is omitted entirely when the backend did not compute it, because those fields
are `whenLoaded` and absent means "not computed", never zero. Money renders with its
currency code where the embed resolved. The payout detail page shows `transfer_reference`
LTR and monospaced, since it is an opaque identifier read character by character against a
bank statement.

## Wave 4 — the remaining verticals (landed)

**Commission / OrderReturn / Review.** Return, commission and refund lines now carry the
`order_items` product snapshot (`product_id`, `product_name`, `variant_name`, `sku`), so a
line names the goods instead of rendering `#4711`; `order_number` embeds so existing links
stop reading `#123`; commission adjustments expose `order_id`/`refund_id`/
`order_item_commission_id` (the frontend model had optimistically declared these for
months); currency embeds on the commission resources.

`OrderItemCommission` had `order_item_id` as a column but **no `orderItem()` relation** — it
had to be added before the snapshot could be read.

Reviews: the list can finally show the vendor's actual job state. `has_vendor_response`
deliberately counts **VendorAdmin replies only** — a review can also carry a *tenant
store-reply*, which is not the vendor's outstanding work — and the morph value is
single-sourced as `ReviewResponse::VENDOR_REPLIER_TYPE` so the one-reply guard and the new
flag cannot drift. `has_answer` is deliberately not responder-restricted: a question the
tenant answered is answered as far as the vendor's queue is concerned. The frontend's
`hasVendorResponse()` was wrong before this (it counted every response, including the tenant
reply, on a payload that carries no responses per row) and now prefers the server flag.

Rather than mutating the shared storefront `Resources\User\Review\*` classes the vendor
controllers were reusing, a `Resources/Vendor/Review/` namespace was added whose resources
**extend** the storefront ones and return `parent::toArray() + [...]` — a strict superset, so
the storefront is byte-for-byte unaffected. Every other module on this guard already had a
`Resources/Vendor/**`; Review was the outlier.

**Inventory / Invoice.** Stock rows carry product identity and link the product — previously
the only grid in the app where the primary entity was unidentifiable. `InventoryBalance` had
**no `variant()` relation at all**, so the eager-load the audit proposed was not loadable as
written and the relation had to be added first. The controller stopped dropping `productId`
and `dateRange`, and now accepts `per_page` while still honouring the old `perPage`. A
read-only `GET /inventory/adjustments` was added, with items **redacted to the vendor's own
variants** — a tenant-authored adjustment can span several vendors, and without that
constraint the new read would have leaked another vendor's quantities.

The vendor invoice list's filters were inert server-side (`listForVendor` accepted `$filters`
and dropped them); they now reach the query, scoped so a hostile `?tenantId=` can only
narrow. `GET /invoices/{id}` exists (the repository method was already there and correct).
The invoice resource gained line `id`s, `due_at`/`paid_at`, `order_id`, a currency embed, and
two clearly distinguished figures: a bcmath `vendor_line_subtotal` and an
`invoice_grand_total` named so it cannot be read as the vendor's share.

Two deliberate divergences from the Admin/User show, both security-load-bearing: the vendor
show does **not** re-`load(['items','orders'])` (that would refetch them unscoped and leak
other vendors' lines), and it does **not** merge `billing_snapshot` back in, because the
vendor base resource omits buyer PII structurally and echoing the raw snapshot would undo
exactly that.

**A 500 found and fixed in passing.** `InventoryService::applyAdjustment()` transitions
`status` on its own pessimistically-locked instance, so the controller's `$adjustment` still
held a null status and the resource threw on `$this->status->value` — **every successful
vendor adjustment POST was a 500**, uncovered by any test. Fixed on both the Vendor and
Tenant controllers.

**`list-page` adoption.** Six surfaces converted (product-list, shipment-list,
notification-inbox, tax-list, shipment-label-list, faq-list), each with a filtered-empty
branch genuinely distinct from true-empty — searching "xyz" no longer says "Nothing here
yet" and offers **Create**. Three surfaces were correctly *not* converted: `report-view` (a
parameterised report viewer, not a list), `notification-preferences`, and `core-config`'s
three reference sections, where the scaffold's four `filteredEmpty*` inputs would all be
dead — there the valuable half of the standard was applied instead (error ≠ empty, with a
retry). Two silent 200-row caps now tell the user they are capped.

Also fixed there: `notification-preferences` froze **every** row while one topic was in
flight (a single `busyTopic` string, now a set), and the inbox printed whole message bodies
into a table cell.

### Still open after Wave 4

- **`inventory.adjustments.show` has no vendor ACL key.** The new adjustments index is gated
  on `inventory.adjustments.create` — the same mechanism as its neighbours, on the reasoning
  that a vendor who may post an adjustment may list the ones they posted. A dedicated key
  needs the generated permission-key pipeline, which is broken in this repo (see
  `CODING-STANDARDS.md`). **This one wants a human decision.**
- **No server-side one-shot guard on `answer`.** `respond` has one; `ProductAnswerController::answer()`
  has no uniqueness check, so a vendor can post unlimited answers to one question. Deliberately
  left alone — it is a behaviour change, not an additive read-path change.
- The invoice dialog was **not** promoted to a routed `/invoices/:id` page despite the show
  route now existing, and no adjustments-history page was added. Both need their own route,
  guard, breadcrumb, states and specs; half-doing either would be worse than not doing it.

## Verification performed

Final state, verified directly rather than taken from any single pass:

- `tsc -p tsconfig.app.json --noEmit`: clean.
- Full suite: **128 files / 738 tests, all passing** (up from 105 / 616 at the start; ~122
  specs were added by this work, several for components that had none).
- `ng build`: exit 0, **no budget warnings**. Initial total 1.16 MB against a 1.22 MB warning
  / 1.4 MB error budget; styles bundle 390.88 kB raw / 36.98 kB transfer.
- Raw `<table>` in `src/app/features`: **0**. Bespoke form-level error paragraphs: **0**.
  Brand-teal literals: **0** (the 5 remaining hits are the documented positive-status tokens,
  the `--aareRiverColor` Tagus primitive, and two positive-status badge colours).
- i18n leaf parity: **1819 = 1819, zero one-sided keys.**
- `track $index`: 3, all in shared components over positional, non-identity lists (skeleton
  placeholders, info-card rows, working-hours slots), which the standard permits.

**Not performed, and not claimable.** No browser verification of any kind. `ng serve` was
withheld by instruction, and the one `ng build` above was run solely to check bundle budgets.
So light/dark, LTR/RTL, mobile, keyboard focus and `prefers-reduced-motion` were reviewed by
reading SCSS and markup only. `ng build` does type-check templates, so template errors are
now genuinely excluded — but *rendering* is not. Highest-risk unverified items:

- the `.dot-btn` 44 px touch-target span — it must not overlap adjacent buttons in a stacked
  mobile card;
- the workspace menu after the `mat-menu-item` swap: `_overlays.scss` rules must still
  out-specify Material's own padding/min-height, and Material's ripple is now on those rows
  for the first time;
- the returns inspection grid at mobile width — five form controls per stacked card;
- Arabic rendering end to end, and the contrast of the amber hover surface;
- the `--workspace-menu-width` behaviour, which is reaching a browser for the first time now
  that the handler actually fires.

## Follow-ups

- Remaining uppercase `#14B8A6` literals in `styles.scss`.
- 59 component-level uses of the `--heraBlueColor` primitive where `CODING-STANDARDS.md`
  wants a semantic token. It *is* theme-aware (re-declared under `body.dark-theme`), so this
  is naming debt rather than a dark-mode bug — worth one systemic pass, not scattered edits.
- A duplicate `:focus-visible` ring declared in both `styles.scss` and `_motion.scss`.
- `dashboard.component.scss` reaches into `app-stat-card` with `::ng-deep` to strip a
  shadow; the right fix is a `[flat]` input on the shared component.
- Port `scripts/generate-backend-types.mjs` from Admin and point it at the vendor guard, so
  enums and permission keys stop being hand-maintained.
