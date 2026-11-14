# Browser QA report — vendor dashboard overhaul, 2026-11-15

Driven with `agent-browser` (Chromium via CDP, session `vendore2e-27e1f6cde10a`) against
`bun run start` (:4200) and the **local** backend (`php artisan serve`, :8000) — the deployed
origin (`app-cart-join.mahmoud-khairy.com`) answered HTTP 530 (Cloudflare origin down) at test
time. Local DB: Laragon MySQL `cartjoin_db`, migrations current, `DemoAccountsSeeder` present
(52 vendors / 1,118 products / 588 orders). Demo vendor's workspaces: Jumia Egypt (has data),
Northstar Marketplace (empty), Riverlane Retail (empty).

## Results

| Area | Flow | Verdict |
|---|---|---|
| Auth | bad-credentials surfaced the offline/error alert correctly when the deployed API was down; good credentials → login | PASS |
| Auth | login → `/auth/select-workspace` with 3 approved marketplaces, "Sign out" present | PASS |
| Workspace | select "Northstar Marketplace" → dashboard scoped to tenant (0 rows everywhere — correct, tenant empty) | PASS |
| Workspace | header switcher → Jumia Egypt (skipLocationChange path), data re-scopes (2 open orders today) | PASS |
| Shell | sidebar sections, nav-search combobox, language switcher, theme toggle, notification bell, breadcrumbs, skip-link | PASS |
| Dashboard | KPI tiles with degradation captions ("Live data not period-scoped"), Today/7/30 switcher, ApexCharts line chart (2 series, accessible name) | PASS |
| Products | list: 5 vendor-scoped rows, entity-card count, filter bar, search | PASS |
| Products | detail `/products/1118`: 8 tabs with counts (Media 0, Variants 1, Pricing, Stock levels, Reviews, Questions, Orders) | PASS |
| Product form | `/products/new` (ar): 17 fields; empty submit blocked with Arabic summary alert + focus moved to first invalid input | PASS |
| Orders | list: 5 orders across the lifecycle (pending → confirmed → shipped → delivered → refunded) | PASS |
| Orders | detail `/orders/584` (pending): summary strip, 9 tabs with counts, inline timeline; NO illegal status/shipment actions | PASS |
| Orders | detail `/orders/585` (confirmed): "Change status" + "Create Shipment" header actions appear; dialog opens (comment field), Escape dismisses — **no mutation applied** (fixtures preserved) | PASS |
| Inventory | balances list: 15 rows; `/inventory/adjust` form renders | PASS |
| Settlements / Payouts | list + detail + payouts: 1 settlement, payout rows render | PASS |
| Commissions | list (8), adjustments (2) — `meta.pagination` envelope consumed correctly | PASS |
| Invoices | list: 5 rows | PASS |
| Reports | revenue/products: snapshot-based; correct informative "Not generated yet" empty state with retry (no snapshots in local DB) | PASS |
| Staff / Roles | staff (3), roles (4) render | PASS |
| Reviews / Questions / Returns / Refunds / Shipping | 1/1/1/1/2 rows | PASS |
| Brands / Categories | 15 rows each — `/brands` now permission-gated (new), renders for ALL-role | PASS |
| Taxes / FAQs / Store configuration / Workspace terms | render; FAQs = 32 Arabic accordion panels | PASS |
| Vendor profile / Account settings / Notifications (inbox + prefs) | render | PASS |
| 404 UX | `/orders/999999` → not-found state, session intact, no logout | PASS |
| i18n / RTL | full ar switch (document reload): `dir=rtl`, `lang=ar`, all visited screens translated (المنتجات، الطلبات، المساعدة/الأسئلة الشائعة…), Arabic-Indic numerals on dashboard period switcher | PASS |
| Dark mode | `body.dark-theme` toggle persists; dashboard/products/order detail legible in dark | PASS |

## Issues found

| # | Severity | Issue | Disposition |
|---|---|---|---|
| 1 | P3 | Dashboard KPI tile: the value column is narrow and wraps ("0.00" breaks into "0.0"/"0" in en; captions wrap heavily in ar) — see `dashboard-en-light.png` / `dashboard-ar-dark.png` | Deferred — polish item for the dashboard tile layout |
| 2 | Info | Theme follows `prefers-color-scheme`; headless Chrome defaults to dark, so the first session renders dark (screenshots named `*-light` actually show dark) | Behavior is by design; noted so screenshots aren't misread |
| 3 | Info | Deployed backend answered HTTP 530 during the pass; all QA ran local | Infra, not app — re-point `environment.development.ts` when it's back |

## Screenshots (this directory)

`dashboard-en-light.png` (dark-rendered, see issue 2), `dashboard-ar-dark.png`,
`products-ar-rtl.png`, `products-ar-dark.png`, `order-404-ar-rtl.png`, `order-detail-ar-dark.png`.

## Not covered in this pass (deferred)

- Full CRUD write flows (create/update product, inventory adjustment submit, staff invite
  accept) — read + validation-UX verified; writes left out to preserve demo fixtures.
- Export/import job lifecycles (202 + poll) — covered by unit specs.
- Permission-negative pass with a limited CUSTOM role (no such account on local DB; create
  via `/vendor-roles` + `/vendor-staff` when needed).
- axe/a11y repeatable audit run (one-off artifacts exist from earlier passes).
