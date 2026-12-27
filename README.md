<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Vendor Portal

**Vendors work across approved stores. Each workspace has its own inventory, orders and payouts.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-vendor--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/CartJoin-Backend)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-vendor.cartjoin.com-2EA043?style=flat-square)](https://vendor.cartjoin.com)
[![CI](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mahmoudkhairy159/CartJoin-Vendor-Dashboard-Frontend/actions/workflows/ci.yml)

[Storefront](https://cartjoin.com) · [Merchant platform](https://platform.cartjoin.com/) · [Laravel API](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Product guides](https://github.com/mahmoudkhairy159/CartJoin-Client-Docs)

</div>

When a vendor switches stores, a slow report from the previous store can arrive after the switch. The [report view](src/app/features/reports/pages/report-view/report-view.component.ts) cancels outstanding reads. The [regression test](src/app/features/reports/pages/report-view/report-workspace-snapshot-read-cancellation.spec.ts) checks that a late response cannot replace the current workspace’s report.

![Vendor dashboard with the selected store, stock alerts and pending product reviews](https://raw.githubusercontent.com/mahmoudkhairy159/CartJoin-Platform-Frontend/fa359d47885c6f9ac085aa5cff8fad8e390212f2/public/guided-screens/vendor-dashboard-960w.webp)


## Try it live — demo accounts

Every surface is deployed and bilingual (English / Arabic). Log in with these demo accounts:

| Surface | Link | Login (identity) | Password |
| --- | --- | --- | --- |
| Storefront — shop as a customer | [cartjoin.com](https://cartjoin.com) | `demo.user@cartjoin.test` | `Cartjoin@12345` |
| Admin dashboard | [admin.cartjoin.com](https://admin.cartjoin.com) | `demo.admin@cartjoin.test` | `Cartjoin@12345` |
| Tenant dashboard | [tenant.cartjoin.com](https://tenant.cartjoin.com) | `demo.tenant@cartjoin.test` | `Cartjoin@12345` |
| Vendor dashboard | [vendor.cartjoin.com](https://vendor.cartjoin.com) | `demo.vendor@cartjoin.test` | `Cartjoin@12345` |
| API | [app.cartjoin.com](https://app.cartjoin.com) | — | — |
| Merchant onboarding | [platform.cartjoin.com/en](https://platform.cartjoin.com/en) | — | — |
| Client guides | [docs.cartjoin.com/docs/en](https://docs.cartjoin.com/docs/en) | — | — |

The storefront login accepts the demo email or any registered mobile. Data resets with each deployment — create your own test orders freely.


## Coverage

| Area | Screens |
|---|---|
| **Catalog** | Vendor products & variants, brand association, pricing |
| **Inventory** | Stock balances per location, low-stock views |
| **Orders** | Vendor line-items within tenant orders, refunds touching vendor products |
| **Money** | Settlements, payout statements, commission rules & adjustments |
| **Workspace** | Vendor profile & addresses, payout accounts, tenant workspace picker |

Products, brands, categories, and order items show their thumbnails in an Image column immediately after ID. Hover for a quick look or activate a thumbnail to open the full image.

On Products, **Saved views** keeps a named preset of your search text, filters, and sort order in the current browser and workspace. Choose the saved name to reapply it and return to page 1.

## Engineering notes

- **Workspace model** — a vendor's active tenant is a per-session choice, not a deployment constant; the workspace store swaps scope without re-login
- **Dual-scoped API** — every request is validated against both `vendor_id` and `tenant_id` server-side; the client sends the active workspace in `X-Tenant-ID`
- **Buyer-redacted invoices** — vendor invoices carry line economics only, no buyer identity; the UI reflects that contract instead of guessing
- **Commission-aware** — settlement screens show the commission rules that produced each line, not just totals
- **Restored filters** — the [filter bar](src/app/shared/components/filter-bar/filter-bar.component.ts) resolves brand and category names through `@cartjoin/dashboard-core/entity-filter-labels` using the workspace's existing dropdown sources. An unresolved chip shows its current ID. The [component tests](src/app/shared/components/filter-bar/filter-bar.component.spec.ts) check that clearing a filter or leaving the page cancels outstanding label requests.

### Product reviews

The [vendor review model](src/app/features/reviews/models/review.model.ts) excludes buyer identity. The list and detail screens use `has_vendor_response` to distinguish a seller reply from a store reply. The [contract tests](src/app/features/reviews/models/review.model.spec.ts) cover that flag and the fallback for older responses that omit it.

### Search and address fields

The [entity picker](src/app/shared/components/entity-select/entity-select.component.ts) clears the previous selection and its options as soon as you type, then waits 300 ms before searching. Looking up a saved name cannot replace an active search. The [picker tests](src/app/shared/components/entity-select/entity-select.component.spec.ts) cover delayed responses, including sources without a detail endpoint. While the list is open or loading, Enter selects the highlighted option if one is available. It cannot submit the surrounding form.

On staff and vendor address forms, changing the country clears both the state and city, including saved values and unfinished searches. The [location fields](src/app/features/geo/components/geo-cascade/geo-cascade.component.ts) wait for a parent before loading active regions and resolve saved values by ID. The [address tests](src/app/features/geo/components/geo-cascade/geo-cascade.component.spec.ts) check disabled controls and dependent requests.

### Sidebar and mobile navigation

At 320px, search and the language switcher should each have a separate touch target. Check both English and Arabic when changing the header. Focusing search expands the field across the toolbar.

On desktop, use the header button to collapse the sidebar. Hover over the rail or focus a link to read its labels. Below 1200px, the same button opens a drawer. Switching layouts keeps the desktop rail preference and starts the drawer closed.

Escape, **Close** and a tap outside the drawer return focus to the header button. Opening a different page moves focus to its main content. The dashboard behind the drawer stays still while you scroll the navigation.

The sidebar marks the most specific link your role can access. Filters and detail pages keep their parent list highlighted. On `/inventory/adjustments?page=2`, only the adjustments link is current.

The [Tagus sidebar](src/app/layout/sidebar/sidebar.component.ts) and header use the same [layout state](src/app/layout/sidebar/sidebar-collapse.service.ts). Bind `[attr.inert]="collapse.drawerOpen() ? '' : null"` to background controls outside the main column. The [sidebar styles](src/styles/_sidebar.scss) mirror the entrance in Arabic and skip it with reduced motion. The [sidebar tests](src/app/layout/sidebar/sidebar.spec.ts) cover navigation, dismissal and switching between layouts.

With the dashboard running locally, set `DASHBOARD_E2E_URL` to its origin and run `node scripts/audit-shell-interactions.mjs`. The script uses API fixtures to check navigation, keyboard focus and workspace switching at three widths in both languages and themes. A failed or empty run exits with a nonzero status. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome.

## Run locally

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend) first. Use Node.js 24.15+ (24.x) and Bun 1.3+ with the checked-in lockfile.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/vendor/v1`.

```bash
bun install --frozen-lockfile
bun run start
```

Open `http://localhost:4200/auth/login` and sign in with a local vendor account you created in the development database.

Run these checks in a separate terminal.

```sh
bun run test --watch=false
bun run lint
bun run knip
bun run format:check knip.json package.json
bun run audit:duplicates
```

Knip follows Angular's entry point, TypeScript and Sass. A same-file reference counts as a use. The named style entries cover the partials loaded through Sass `meta.load-css` in `src/styles.scss`. Angular compilation checks HTML bindings.

The related IDs table supports complete embedded lists. The geo permission catalogue documents assignable reference keys, while notification permissions are deliberately empty. Keep these shared contracts as explicit entries. Signed-in staff can use the geography lookups and their own inbox without an additional grant.

Pass the files you want checked to `bun run format:check`. The optional duplicate scan prints matches of at least 60 tokens under `src/app`, excluding specs, generated enums and permission keys.

## Generated files

[CI](.github/workflows/ci.yml) runs `bun run gen:types:check` and `bun run gen:icons:check`. Both commands leave the working tree unchanged.

The type generator reads `../CartJoin-Backend` by default. Use `--backend <path>` or `BACKEND_REPO_PATH` to select another checkout, including the revision pinned in CI. The generator checks the hand-maintained `src/app/core/authorization/permission-keys.ts` against each module’s `config/vendor_acl.php` and leaves the file intact.

[The Vendor enum manifest](scripts/vendor-enums.json) lists each adopted PHP source as `Module/Filename.php`. It includes contracts retained for compatibility even when the app has no current imports. Knip excludes the generated directory. The generator checks every listed source against `Modules/<Module>/App/Enums/<Filename>.php` and rejects missing sources, duplicate outputs and unexpected files. The CI check also rejects missing or changed output without writing files.

To adopt an enum, add its source to the manifest and run `bun run gen:types`. The same command restores missing output. To retire a contract, verify its consumers and remove both its manifest entry and generated file in the same change. Run `bun run gen:types:check` and `bun test scripts/generate-backend-types.test.mjs` before committing.

After changing icon references or updating dashboard-core, run `bun run gen:icons` with `uv` installed. Commit both `src/styles/_remixicon-subset.scss` and `src/styles/remixicon-subset.woff2`. The generator includes icons used by RTL styles. CI checks the source and output hashes without running Python.

## Dashboard loading

Startup loads the selected translation file. If Arabic is unavailable at startup, the app tries English and keeps the saved preference for the next visit. Keep the English and Arabic keys in sync. The browser selects WOFF2 fonts by Unicode range. Charts reserve their layout space and load the renderer when they enter the viewport. Test a cold login and a chart page in each language after changing these paths.

## The platform

CartJoin also includes a [merchant platform](https://github.com/mahmoudkhairy159/CartJoin-Platform-Frontend) and these companion repositories.

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>

## Report generation and exports

Order operations and shopping funnel share the
[report detail styles](src/app/features/reports/report-detail.scss) for filters,
actions and tables. The customer cohorts report keeps its wider table layout.

Customer cohorts, merchant lifecycle, order operations and shopping funnel use the
[report job tracker](src/app/features/reports/report-job-tracker.ts). Generation
and export run independently. Each tracker checks immediately and then every
three seconds for up to 40 ticks. It skips ticks while a request is pending and
times out each request after 15 seconds. A slow job can still be running after
the last check. Generation is unavailable until the snapshot request finishes.
If a status check times out or fails, **Recheck export** uses the existing job ID.

Changing the applied period or leaving a report cancels outstanding checks.
Changing the vendor workspace also cancels checks for the previous store.
The [cohort tests](src/app/features/reports/cohorts/cohort-report.component.spec.ts)
cover cancellation, export retries and generation refresh.
