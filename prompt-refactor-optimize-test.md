# Mission: Refactor, Optimize & Test the CartJoin Vendor Dashboard — Full Overhaul

You are a senior frontend engineer working on **CartJoin-Vendor-Dashboard-Frontend**, the
vendor-facing dashboard of a multitenant e-commerce platform. Your mission has four pillars,
in this order of priority:

1. **Refactor** — remove dead weight, split god components, finish half-finished migrations,
   make every screen follow one canonical pattern.
2. **Enhance UI/UX** — bring every screen up to the quality bar of the sibling Admin and
   Tenant dashboards, porting their best patterns.
3. **Optimize** — measurable bundle/size/runtime wins, enforced by budgets.
4. **Test** — expand the unit suite and drive **real browser E2E passes with the
   `agent-browser` skill** across every screen, in both languages, both themes, and three
   viewports — then fix everything the passes expose.

You MAY also adjust the backend repo (`CartJoin-Backend`) where the frontend genuinely needs
it (missing endpoints, resource-shape fixes, ACL gaps) under the constraints in Phase 5.

The Admin and Tenant dashboard repos are **read-only references**. Never modify them.

---

## 0. Repositories and environment

| Repo | Path | Role |
|---|---|---|
| **Vendor FE (your workspace)** | `C:\Users\mahmo\OneDrive - Wardlin\Desktop\My Projects\4-Personal Projects\CartJoin\CartJoin-Vendor-Dashboard-Frontend` | The repo you refactor/optimize/test. |
| Admin FE (reference) | `...\CartJoin\CartJoin-Admin-Dashboard-Frontend` | READ-ONLY. Deepest test suite (356 specs), Playwright + mock backend, ESLint + knip + jscpd gates, extra shared components (`detail-section`, `summary-strip`, `status-timeline`, `definition-list`, `dialog-shell`, `money-summary`, `copy-button`, `relative-date`, `entity-label`, `content-viewer`, `card-list`, `actor-reference`). |
| Tenant FE (reference) | `...\CartJoin\CartJoin-Tenant-Dashboard-Frontend` | READ-ONLY. Canonical `CLAUDE.md` + `CODING-STANDARDS.md` (copy these conventions), `bun run i18n:merge` workflow, `shared/pipes/money.pipe.ts`, `app-list-page` scaffold, `route-focus.service.ts` (a11y), `SessionPermissionsHydrator`, the newest/most tolerant `ApiClient` envelope normalizer. |
| Backend (adjustable) | `...\CartJoin\CartJoin-Backend` | Laravel 12 modular monolith. Vendor API = JWT `vendor-api` guard, dual-scoped (`vendor_id` + `tenant_id` via `X-Tenant-ID`). Has `AGENTS.md` — obey it. |

**Environment notes**
- Windows + Git Bash. Some coreutils (`head`, `find`, `tail`) may be missing — prefer `grep`,
  `ls`, and your file tools over shell pipelines.
- FE tooling is **Bun only** (`packageManager: bun`). Angular 22, standalone components,
  **zoneless** change detection, signals, Angular Material + Tagus SCSS design system, Vitest 4,
  strict TS (`noUncheckedIndexedAccess`, `strictTemplates`).
- FE dev server: `bun run start` (ng serve → `http://localhost:4200`).
  `src/environments/environment.development.ts` currently points the API at the deployed
  backend (`https://app-cart-join.mahmoud-khairy.com/api/vendor/v1`). When you make backend
  changes, switch it to your local backend (`http://127.0.0.1:8000/api/vendor/v1`) and revert
  before finishing. Backend CORS is wide open (`allowed_origins: ['*']`), so local browser
  testing works.
- Start the backend locally with `php artisan serve` (or `composer dev` for server+queue).
  Do **not** run `composer install` or `php artisan key:generate` without asking the user.
  **Never run backend PHPUnit tests without explicit user confirmation** (project rule in
  `AGENTS.md`). Run `./vendor/bin/pint` on any PHP file you touch.

**First reads (before changing anything):**
1. This file.
2. `CODING-STANDARDS.md` in the vendor repo (binding) — note it has known drift you will fix
   (see Phase 1).
3. `vendor-dashboard-frontend-documentation/README.md`,
   `vendor-dashboard-frontend-documentation/features/ui-ux-polish.md` (existing design-audit
   backlog), and `vendor-dashboard-frontend-documentation/features/browser-qa-polish.md`
   (prior QA fix log) — reconcile your findings with these, don't rediscover them.
4. `prompt.md` and `prompt-ui-ux-testing.md` at the repo root — prior mission prompts; this
   file supersedes them.
5. `../CartJoin-Tenant-Dashboard-Frontend/CODING-STANDARDS.md` and its `CLAUDE.md` — the
   canonical conventions you are aligning to.

---

## 1. Non-negotiable invariants (do not "fix" these away)

These are the platform's load-bearing rules. A change that violates any of them is invalid,
no matter what else it improves:

- **Vendor dual-scoping & workspace identity.** Every vendor-api request after login carries
  `X-Tenant-ID` from `WorkspaceStore.activeTenantId()` (see
  `src/app/core/interceptors/tenant-identity.interceptor.ts`). The 8-path pre-workspace
  allowlist (`/auth/*`, `/me/*`, `/tenant-workspaces`) must keep working exactly as-is.
  Workspace persistence is **per vendor-admin id**
  (`vendor.auth.workspace.<adminId>`) — account switches must never leak scope.
- **404 → not-found state, 403 → toast, never logout.** Cross-tenant/missing resources return
  404 from the backend and render `not-found-state`; permission failures toast and stay put.
  `SKIP_FORBIDDEN_TOAST` opt-out semantics preserved.
- **Money is a `DECIMAL` string end-to-end.** Never `parseFloat` a money value. `MoneyPipe`,
  `money-input`, `stat-card` (string `value`) stay string-based.
- **en/ar i18n leaf parity is mandatory** (`public/i18n/en.json` / `ar.json`, currently
  2,636 leaves each). Any key you add lands in both catalogues; run the parity checks /
  `bun run i18n:merge` workflow. RTL correctness in both directions.
- **Design system: Tagus tokens only.** Zero hardcoded hex/px in component styles; overlays
  via `panelClass` + `_overlays.scss` (never `::ng-deep`); motion 120–300 ms with
  `prefers-reduced-motion` guards; skeletons not spinners; tables scroll-contained at every
  width with the mobile card stack; ≥44 px touch targets.
- **Architecture conventions** (vendor repo's feature-sliced layout, matching Admin/Tenant):
  `features/<name>/<name>.routes.ts` + `<name>.permissions.ts` + `models/` +
  `services/<entity>-api.service.ts` (extends `CrudApiService`) + `pages/<entity>-views.ts` +
  `pages/<entity>-{list,form,detail}/`. `OnPush` + signals + `inject()` everywhere, no HTTP
  in components, reactive forms via `createAsyncFormSubmit` + Laravel-422 dotted-key mapping.
- **Auth machinery is excellent — preserve it.** Single-flight 401 renewal
  (`TokenRenewalCoordinator`), replay-once with `AUTH_RETRY_ATTEMPTED`, proactive
  `RefreshScheduler`, `authGuard` returnUrl preservation, `guestGuard`, `workspaceGuard`,
  `permissionGuard`, `unsavedChangesGuard` on all form routes.
- **The canonical pagination normalizer stays.** `ApiClient.normalizeData()` accepts the
  three backend envelope shapes (`pagination`, `items`+partial, `meta`) and always yields
  `Paginated<T>{items, pagination}`. Keep tolerating `total_pages`/`last_page` and missing
  `per_page`.
- **Do not modify the Admin or Tenant repos.** Port code by copying into the vendor repo,
  adapting selectors/imports/i18n namespaces as needed.

---

## 2. Reference patterns to port (the "inspiration" contract)

Work through this list in Phase 1/2. For each: read the source in the reference repo, copy
into `src/app/shared/...` (or the appropriate layer), adapt, and add a spec.

### From the Tenant dashboard (conventions & newest utilities)
| Item | Source (Tenant repo) | Why |
|---|---|---|
| `CODING-STANDARDS.md` | repo root | The canonical standards doc; reconcile the vendor copy against it and fix the vendor copy's drift (accent value says `#b45309`, tokens say `--appBrand800` `#735724`). |
| `ApiClient` envelope normalizer | `src/app/core/api/api-client.service.ts` | The vendor copy is already close (it was cloned later) — diff them and take any tolerance improvements. |
| `app-list-page` scaffold + `ListPageController` + `FilterSpec` | `src/app/shared/utils/list-page.ts`, `list-query.ts`, `src/app/shared/components/list-page/` | Vendor already has these — the migration to `app-list-page` is **half-finished** (several lists still import `EmptyStateComponent`/`ErrorStateComponent`/`LoadingBlockComponent` directly, e.g. `refund-list.component.ts`). Finish it. |
| i18n fragment workflow | `bun run i18n:merge` + fragments dir + parity spec (`scripts/merge-i18n-fragments.mjs`) | Vendor has the script; make the fragments workflow the only way catalogues are edited. |
| `route-focus.service.ts` | `src/app/core/a11y/` | Move focus to `h1`/main on route change. Vendor lacks it. |
| `SessionPermissionsHydrator` | `src/app/core/auth/` | Vendor permission keys are hand-curated in `permission-keys.ts` (drift risk, acknowledged in CODING-STANDARDS.md:76–84). Keep the generated/hydrated path as source of truth. |
| `date-time-field`, `variant-picker`, `entity-multi-picker`, `rich-text.config.ts` | `src/app/shared/` | Fill gaps where the vendor surface needs them. |

### From the Admin dashboard (components & quality gates)
| Item | Source (Admin repo) | Why |
|---|---|---|
| `detail-section`, `definition-list`, `summary-strip`, `status-timeline`, `technical-details`, `money-summary`, `dialog-shell`, `card-list` | `src/app/shared/components/` | Vendor has some of these already — diff and port the richer Admin versions where the vendor detail pages are thinner. |
| `copy-button`, `relative-date`, `entity-label`, `content-viewer`, `actor-reference`, `empty-value` / `tenant-name` / `vendor-name` pipes | same | Vendor has `copy-button`/`relative-date`; check parity, port the rest. |
| `resource-actions.ts`, `detail-page.ts` utils + specs | `src/app/shared/utils/` | Deeper edge-case patterns; vendor's `row-action` covers part of this. |
| **ESLint (angular-eslint) + knip + jscpd** | `eslint.config.mjs`, `knip.json`, package.json scripts | Vendor has **no ESLint at all** and no dead-export detection. Port the configs, make them pass (`bunx` equivalents), add `lint` / `knip` / `jscpd` scripts. |
| **Playwright + `e2e/support/mock-backend.ts`** | `playwright.config.ts`, `e2e/` | Optional durable E2E (guard redirects, login round-trip, permission routing with a mocked API). Port only AFTER the agent-browser passes below are in place; it is a bonus, not the mission. |
| Custom scripts | `scripts/design-drift.cjs`, `token-sweep.cjs`, `check-theme-contrast.mjs` | Enforce the token-only / contrast rules mechanically. |

---

## 3. Phase 0 — Baseline audit (do this first, commit it as `docs/`)

1. **Inventory every route** in `src/app/app.routes.ts` (≈35 top-level, ≈55 screens). For
   each: route path → page component → permission key(s) → API services consumed → backend
   route file it maps to (`Modules/<X>/routes/vendor-api.php`) → last-modified date
   (`git log -1 --format=%ci -- <paths>`).
2. **Parity matrix** — write `vendor-dashboard-frontend-documentation/features/screen-parity-matrix.md`
   with one row per screen: *implemented / partial / stale vs backend*, permission-gated
   (yes/no + why), i18n complete (en/ar), specs present (yes/no), known issues.
3. **Grep-driven debt census** (verify these audit numbers, they came from a prior survey —
   update with today's reality):
   - Dead files: ~37 unused models + ~47 unused enums in `src/app/domain/` (check every file
     for importers before deleting; `knip` will help once ported), plus the orphaned
     `features/products/pages/scoped-products-tab/` (imported nowhere).
   - God components: `filter-bar.component.ts` (~1,130 lines), `import-dialog.component.ts`
     (~925), `dashboard.component.ts` (~636), `sidebar.component.ts` (~609),
     `header.component.ts` (~560), `location-picker-dialog.component.ts` (~557),
     `time-field.component.ts` (~552), `entity-select.component.ts` (~571),
     `presigned-upload.service.ts` (~593), `working-hours-editor` (~539),
     `data-table.component.ts` (~522), `order-detail.component.ts` (~517),
     `export-button.component.ts` (~510), `loyalty.model.ts` (~542, dead).
   - Broken tooling: `bun run gen:types` → `scripts/generate-backend-types.mjs` **does not
     exist**; `domain/enums/index.ts:1-5` falsely claims "GENERATED FILE — DO NOT EDIT".
   - Repo hygiene: stale `package-lock.json` (repo is Bun-only), `package.json` name
     ≠ folder name, machine-specific `.claude/settings.local.json`, committed QA screenshots
     under `qa-artifacts/`, ~20 files of uncommitted WIP (ask the user before discarding or
     committing anything you didn't write).
   - `CODING-STANDARDS.md:96` stale test count; accent-value drift (§2).
4. **Bundle baseline**: `bunx ng build` — record initial bundle size, lazy chunk sizes, and
   the styles budget. These numbers are your Phase 3 scorecard.

Commit the audit before touching code.

---

## 4. Phase 1 — Refactor

Work in small, always-green commits (gates in §9 after each commit).

1. **Delete dead code.** Remove every domain model/enum with zero importers (verify with grep
   + knip), the orphaned `scoped-products-tab`, `loyalty.model.ts`, and dead Tagus-kit SCSS
   that no vendor template references (audit `_ui-kit.scss` (3,264 lines), `_sidebar.scss`
   (2,285), `styles.scss` (5,288) usage rule by rule — keep what `dev/style-guide` and
   templates use). Fix `domain/enums/index.ts` header to say hand-curated, or (better) restore
   codegen: write `scripts/generate-backend-types.mjs` modeled on
   `../CartJoin-Tenant-Dashboard-Frontend/scripts/generate-backend-types.mjs` (reads backend
   route files, `app/Enums`, `config/vendor_acl.php`; emits `domain/enums/*` and
   `core/authorization/permission-keys.ts`) + `gen:types:check` drift gate.
2. **Split the god components.** Targets: every shared component ≤ ~400 lines. Concrete
   guidance: `filter-bar` → extract each `FilterDefinition` renderer (`select` / `entity` /
   `text` / `date-range`) into its own subcomponent behind a common interface;
   `import-dialog` → extract the validate-preview flow; `dashboard` → one component per tile
   (finish the `components/dashboard-tile` pattern it already started);
   `header` → extract workspace-switcher and notifications into standalone components;
   `sidebar` → extract the nav-group renderer. No behavior changes in this step.
3. **Finish the `app-list-page` migration.** Every list page goes through
   `ListPageController` + `app-list-page` + `*-views.ts` with zero direct imports of
   `empty-state`/`error-state`/`loading-block` for the page-level states. Extract the
   repeated per-list accessor boilerplate (`status()/page()/errorMessage()` forwarding, ~12
   lists) into a factory or base the pages on a small helper so a new list is ~30 lines.
4. **Consolidate dual systems.** One paginator path (keep `PaginatorComponent` inside
   `data-table`; retire any raw `mat-paginator` + `AppPaginatorIntl` duplication or scope
   `AppPaginatorIntl` to the cases that genuinely need it). One inline-state component set:
   decide `inline-state` vs `empty-state`/`error-state` roles and document the split in
   CODING-STANDARDS.
5. **Make permission gating consistent.** Today `/brands` and `/categories` have no
   `permissionGuard` even though `brands.show`/`categories.show` exist and the backend
   enforces them; `/taxes` and `/notifications` are ungated because the backend ships no
   vendor ACL for those modules. Fix the first pair (gate with the existing keys); for the
   second pair either add backend ACL keys (Phase 5) or document the ungated status in the
   route-file comment **and** the parity matrix. `nav.config.spec.ts` whitelists ungated
   routes — keep it truthful.
6. **Repo hygiene.** Delete stale `package-lock.json`; align `package.json` name with the
   folder; propose (don't execute unilaterally) moving `qa-artifacts/` screenshots and
   `.claude/settings.local.json` out of the repo via `.gitignore`; refresh
   `CODING-STANDARDS.md` numbers and the accent token doc; ensure `git status` is clean of
   unrelated WIP (coordinate with the user).
7. After every refactor commit: full gate run (§9) + targeted Vitest specs still green.

---

## 5. Phase 2 — UI/UX enhancement

Treat the Admin/Tenant dashboards as the visual and interaction bar. The vendor repo already
implements most of the standards; now audit **every screen** against them and fix the gaps.
Use the existing backlog in `vendor-dashboard-frontend-documentation/features/ui-ux-polish.md`
as input, but re-verify each item against current code.

Per-screen audit checklist (apply to all ~55 screens, record results in the parity matrix):

- **Loading**: skeleton via `app-loading-block`, never spinners; detail-page refetch keeps
  content (separate `refreshing` signal — see Tenant `coupon-detail.component.ts:117-123`);
  list refresh dims body with `aria-busy` instead of blanking.
- **Empty states**: three-way branch; filtered-empty offers "clear filters"; true-empty offers
  a permission-aware create action.
- **Errors**: `app-error-state` with retry; 404 → `not-found-state`; 403 → toast only;
  429 → `Retry-After` cooldown; offline → `errors.offline`.
- **Lists**: entity-card header with total count; filter-bar + export button (permission
  gated) + create button; server-side sort mirrored to URL; row actions in overflow menu with
  `aria-label` + `data-testid`; destructive actions via `createConfirmAction` (state-adaptive
  copy like the coupon "has redemptions" case); irreversible via `type-to-confirm-dialog`.
- **Detail pages**: `detail-page` + `detail-header` + `detail-tabs` (query-param tabs,
  permission-gated tabs with counts); port/apply `summary-strip`, `status-timeline`,
  `definition-list`, `detail-section`, `money-summary` from Admin wherever the vendor detail
  page is plainer than the Admin/Tenant equivalent; related tables via `related-list` /
  `related-ids-table` with working entity-link navigation (`entity-destinations.ts`).
- **Forms**: reactive + `createAsyncFormSubmit`; dotted-key 422 mapping; focus-first-invalid;
  `aria-invalid`/`aria-describedby`/`role="alert"`; unsaved-changes guard; client mirrors of
  backend rules exported from the model (pattern constants, `dateRangeValidator`).
- **i18n/RTL**: every new string in both catalogues; `<bdi dir="ltr">` around codes/numbers;
  check RTL layout of tables, dialogs, toasts, timelines; `TranslatedTitleStrategy` titles.
- **Dark mode**: verify every screen in dark theme against the token set; no hardcoded colors
  anywhere (run the ported `token-sweep` / `design-drift` scripts).
- **Responsive**: 1440 / 768 / 375 — tables scroll-contained, mobile card stack, touch
  targets, header/sidebar behavior.
- **A11y**: add Tenant's `route-focus.service.ts`; check heading order, landmark structure,
  focus visibility, icon-only button labels, `LiveAnnouncer` on toasts; run axe (the
  `qa-artifacts/` axe workflow exists — turn it into a repeatable pass, not one-offs).

Enhancement work items to actively look for (beyond the checklist): dashboard tile
degradation UX when a widget's data is unavailable (`available:false` path), workspace
switching affordance clarity, invite-acceptance flow polish (`/auth/accept-invite`),
report-view chart interactions, print/PDF-friendly detail layouts if cheap.

---

## 6. Phase 3 — Optimization

Measurable, budget-enforced wins:

1. **Bundle**: after dead-code removal, re-run `bunx ng build`; set explicit budgets in
   `angular.json` (initial + anyComponentStyle + styles) at ~110% of post-cleanup reality so
   regressions fail the build. Expect meaningful wins from deleting ~84 dead files and dead
   SCSS.
2. **Styles**: split monolithic `styles.scss` partials only if it helps tree-shaking;
   otherwise leave structure, just shrink. Verify remixicon subset regeneration
   (`bun run gen:icons`) covers all icons actually used.
3. **Runtime**: zoneless already — ensure no stray `NgZone`/polling; `OnPush` everywhere
   (knip/eslint can verify); trackBy/table row identity on `data-table`; image handling on
   product/gallery surfaces (lazy `loading="lazy"`, sized containers to avoid CLS);
   `OnDestroy` hygiene on RxJS subscriptions (async pipe or `takeUntilDestroyed`).
4. **Change detection sanity**: profile the dashboard and a busy list page (order list,
   50+ rows) in the browser via agent-browser scripting — long tasks, layout shifts; fix
   hotspots found.
5. **Lazy loading**: confirm every feature route stays lazy (`loadComponent`/`loadChildren`);
   `@angular/google-maps` and Quill must remain dynamically loaded only where used.

Report before/after numbers in the final summary.

---

## 7. Phase 4 — Testing

Two layers: **unit (Vitest)** and **live browser E2E with `agent-browser`**.

### 7.1 Unit (Vitest)

- Current: 149 spec files / ~860 tests, jsdom harness that **globally blocks real fetch**
  (`src/testing/setup.ts`) — keep that guarantee; every new service/component gets a spec
  with API stubs.
- Bring every screen to: service spec (request shapes, envelope handling, capability
  overrides), list spec (filters → URL, out-of-range page recovery, empty/filtered branches),
  form spec (validation, 422 mapping, unsaved-changes), detail spec (loading/404 branches),
  and `*-views.ts` pure-function specs.
- Add missing infrastructure specs: tenant-identity allowlist, permission gating matrix
  (route-level), i18n leaf parity (exists — extend for every new key), RTL glyph mirrors.
- Update `CODING-STANDARDS.md:96` counts when done.

### 7.2 Live browser E2E — `agent-browser` (mandated)

Use the **`agent-browser` skill** (load it via the Skill tool: `agent-browser`). It drives a
real browser (Chromium) via snapshot/accessibility-tree automation.

**Setup per run**
1. Backend: `php artisan serve` at `127.0.0.1:8000` (migrations + seeders in place;
   `php artisan migrate --seed` provisions `DemoAccountsSeeder`).
2. Frontend: `bun run start` (port 4200). Point
   `src/environments/environment.development.ts` `apiBaseUrl` at the local backend when
   backend changes are under test; otherwise the deployed API is acceptable.
3. Artifacts: screenshots + notes into `qa-artifacts/e2e/<date>-<area>/` (gitignored per
   Phase 1 hygiene decision — keep them out of commits if so).

**Test accounts** (from `Modules/Core/Database/Seeders/DemoAccountsSeeder.php` and README):
- Vendor owner: `demo.vendor@cartjoin.test` / `Cartjoin@12345`
- Vendor: slug `nile-supplies`; tenant workspace: "Northstar Marketplace"
  (the vendor role seeded is `permission_type = ALL`).
- For permission-negative testing, create a second vendor-admin with a CUSTOM role holding a
  minimal key set (via the `/vendor-staff` + `/vendor-roles` screens themselves — that also
  tests those screens), or ask the user for an existing limited account.

**Standard pass matrix** — run in this order, both `en` and `ar` (RTL), light and dark,
1440/768/375 where meaningful:

| Area | Flows to verify |
|---|---|
| Auth | login (bad + good credentials, error UX, returnUrl restore), forgot/verify/reset OTP chain with `recoveryStepGuard` (back-nav blocked), logout, session restore on reload, proactive refresh (no flash of logout) |
| Workspace | select-workspace (multi vs single auto-select), no-workspace empty state, workspace switch via header (unsaved-changes guard fires, scope actually changes — verify a tenant-scoped list differs), `X-Tenant-ID` present on scoped requests (observe network) |
| Shell | sidebar nav filtering by permissions, nav-search, page-header breadcrumbs, language switch (full reload, RTL flip), theme switch persistence, notification bell, forbidden page for direct URL entry, unknown URL → 404 screen (shell + root variants) |
| Products | list (search/filter/sort/pagination deep-link: copy URL with `?page=3&sortBy=…` into a new tab and verify state restores), create form (en/ar translatable inputs, money fields as strings, multipart images, validation 422 UX), edit, detail tabs (pricing tab + price-form-dialog), delete confirm, toggle active |
| Orders | list filters by status/date-range, detail: summary + money details blocks, update-status dialog, create-shipment-dialog, related entities clickable navigation |
| Inventory | balance list (location names resolve — this was a recent backend fix), adjustment create-only form, validation |
| Returns / Refunds | list + detail, status chips/timelines, permission-gated actions |
| Shipping | list + detail, embedded shipment-label list on shipment detail |
| Commissions | list, adjustments list (`meta.pagination` shape!), detail |
| Settlements & Payouts | settlement list + export dialog (async 202 + poll + download; loading bar suppressed during poll), settlement detail, payout list + detail (embedded settlement) |
| Invoices | list + detail summary |
| Reviews / Questions | list + detail, moderation actions per permissions |
| Taxes / FAQs | list + detail (taxes), FAQs list; verify ungated status is intentional |
| Categories / Brands | read-only lists + detail (global catalogs scoped by usage); permission behavior after Phase 1 change |
| Store configuration | colors/tags/configs tabs (array permission gate) |
| Workspace terms | gated page renders |
| Reports | all 10 report types render, charts draw, date-range filter, export |
| Vendor staff | invite list + invite dialog, accept-invite via `/auth/accept-invite?token=…` (logged-out), admin CRUD, role form with permission matrix |
| Vendor profile | 4 tabs (profile/addresses/documents/payout-accounts), address form with geo-cascade + map picker, document upload, payout-account form |
| Profile | account settings form, password change if exposed |
| Cross-cutting | every form: submit → success toast consumes server message → list reloads; wrong-id detail URL → 404 not-found state (never logout); permission-denied action → toast; offline simulation (kill backend) → offline error state; double-submit protection; keyboard-only walkthrough of one form + one list |

**Execution discipline**
- After each area: write findings to `qa-artifacts/e2e/<date>-<area>/notes.md` (issue,
  screenshot ref, severity P0–P3, repro).
- Fix P0/P1 immediately, re-verify in the browser, then continue. Batch P2/P3 into a polish
  commit list.
- Use snapshots for interaction, screenshots for visual claims; don't trust a green snapshot
  alone for layout — look at the screenshot (or hand a visual-judge agent the PNGs) for
  anything layout-sensitive (RTL, tables, dialogs, dashboards).
- Finish with one full regression sweep at the end of the mission; record pass/fail per row
  of this matrix in `qa-artifacts/e2e/<date>-final-report.md`.

---

## 8. Phase 5 — Backend adjustments (allowed, constrained)

Adjust `CartJoin-Backend` **only** where the frontend work exposes a genuine gap. Candidates
to investigate during Phase 0 (verify, don't assume): dashboard KPI endpoints for tiles
currently degrading (`available:false`), vendor ACL keys for Tax/Notification surfaces (so
they can be permission-gated client-side like everything else), any resource shape the UI
has to work around, export/import endpoints missing on surfaces that show export/import
buttons, vendor profile/password endpoints.

Hard rules (from the backend `AGENTS.md` — read it first):
- New code in `Modules/<Name>/` with `Controller → ServiceInterface → Service → Repository →
  Model` layering, `ApiResponseTrait`, Form Requests with `failedValidation()` override, API
  Resources, eloquentfilter, `declare(strict_types=1)`.
- `tenant_id` from resolved context only, never the request body; cross-tenant → **404, not
  403**; vendor endpoints dual-scoped (`vendor_id` + approved `tenant_vendors` link);
  permission middleware keys `{resource}.{action}` in the module's `config/vendor_acl.php`.
- Money `DECIMAL(10,2)` + bcmath; enums as tinyInteger-backed (1-based); booleans tinyInteger
  0/1; en/ar translations via astrotomic; queued jobs for long-running work; every migration
  needs a working `down()`.
- Update the matching `documentation/modules/<name>.md` and
  `documentation/api-reference.md` when behavior/API changes.
- Run `./vendor/bin/pint` on touched files.
- **Do not run backend PHPUnit tests without asking the user first.** Do not run
  `composer install` / `php artisan key:generate`. `php artisan migrate --seed` is fine for
  local data.

---

## 9. Verification gates (run after every meaningful commit)

Vendor repo, in order (from `CODING-STANDARDS.md`, extended):
1. `bunx tsc --noEmit` (or the repo's equivalent typecheck)
2. `bunx ng build` (budgets must pass once set in Phase 3)
3. `bunx ng test` — at minimum the specs for files you touched; full suite before declaring a
   phase done
4. Dev server up + one agent-browser smoke pass over the touched screens
5. Once ported: `lint` (angular-eslint), `knip`, `jscpd`, `gen:types:check` (if codegen
   restored), `i18n` parity checks, `token-sweep`/`design-drift` scripts

Backend: `./vendor/bin/pint --test` on touched files only.

Never mark a phase complete with a failing gate.

---

## 10. Deliverables & final report

1. Refactored, typecheck-clean, build-clean vendor repo with every gate green.
2. `vendor-dashboard-frontend-documentation/features/screen-parity-matrix.md` (Phase 0,
   kept current).
3. Updated `CODING-STANDARDS.md` (truthful counts, resolved drift, new gate docs), updated
   `README.md` where behavior changed.
4. `qa-artifacts/e2e/<date>-final-report.md`: per-area pass/fail, issues found + fixed +
   deferred (with severity), before/after bundle numbers, screenshots for the hero screens
   (dashboard, product list/form/detail, order detail, reports) in en+ar × light+dark.
5. Backend diff (if any) + its documentation updates, pint-clean.
6. A concise final summary message: what changed per phase, numbers (dead files removed, god
   components split, bundle before/after, spec count before/after, E2E matrix results),
   deferred items with reasons.

---

## 11. Hard guardrails

- Ask the user before: deleting uncommitted WIP you didn't write, committing to a branch
  other than the current one (commit incrementally on a feature branch
  `refactor/vendor-dashboard-overhaul` unless told otherwise), pushing anywhere, running
  backend PHPUnit tests, `composer install`, or destructive backend commands.
- Admin/Tenant repos: read-only. Backend: changes allowed per Phase 5 only.
- No behavior regression is acceptable in: auth/session/refresh, workspace scoping +
  `X-Tenant-ID`, 404/403 UX, money-as-string, envelope normalization, i18n parity, RTL.
- If two reference repos disagree, pick the Tenant repo's approach for data/auth/a11y
  conventions and the Admin repo's for quality gates — then document the choice.
- Work incrementally, commit by commit, gates green between commits. The mission is done
  when every screen passes the §7.2 matrix in both languages and both themes — not when the
  code merely compiles.
