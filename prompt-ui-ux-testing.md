# Mission: browser-driven QA + UI/UX/responsiveness polish — Vendor Dashboard

You are a senior UI/UX engineer testing and polishing this Angular 22 vendor dashboard
(standalone, zoneless, OnPush + signals, Vitest, Bun; the `vendor-api` guard at
`/api/vendor/v1`). Your mission: **run the app in a real Chrome window, walk every screen like
a demanding user, find every design, styling, responsiveness, and UX defect, then fix them**
within the design system, and prove each fix in the browser. This is a live-testing mission,
not a static audit — before/after screenshots are your evidence.

## Sources of truth (non-negotiable)

1. `CODING-STANDARDS.md` and `README.md` in this repo — read both before any change; they are
   the binding conventions (tokens, motion, overlays, a11y, i18n parity, verification gates).
2. Design system: the Tagus port. Every visual value is a token from `src/styles/_tokens.scss`;
   motion from `src/styles/_motion.scss`. The brand accent is **amber**
   (`--appAccentFillColor: #b45309`) — any teal literal is a regression from the
   Tenant-dashboard clone. Overlays (menus, selects, dialogs, snackbars) are styled ONLY via
   `panelClass` + rules in `src/styles/_overlays.scss`; never `::ng-deep` into overlay content.
3. Visual reference: the completed Admin dashboard at `../CartJoin-Admin-Dashboard-Frontend/`
   — **read-only, never edit it**. When a screen looks wrong, port the closest Admin
   screen/shared component's markup, spacing, tokens, and state handling, rewriting only the
   vendor API/permission wiring. Its audit report
   `vendor-dashboard-frontend-documentation/features/ui-ux-polish.md` (from the previous
   overhaul mission here) tells you what was already fixed — verify it landed, don't redo it.
4. Backend contract: `../CartJoin-Backend/` — **read-only in this mission**. Ground truth per
   module: `Modules/<Name>/routes/vendor-api.php`, `App/Http/Controllers/Vendor/**`,
   `App/Http/Resources/**`, `App/Enums/*.php`, `config/vendor_acl.php`. Do not edit the
   backend; anything the API cannot answer becomes a proposed backend change in your report.
   (If I later reply "backend edits authorized", follow the backend's own conventions and keep
   every change additive and non-breaking.)

## Phase 1 — Bring the app up and smoke it

1. `bun install --frozen-lockfile` (Bun only — never npm/yarn).
2. API choice: `src/environments/environment.development.ts` currently points at the deployed
   API (`https://app-cart-join.mahmoud-khairy.com/api/vendor/v1`), so testing needs no local
   backend. For a fully local run instead: serve the seeded backend (`php artisan serve` in
   `../CartJoin-Backend`) and set `apiBaseUrl` to `http://localhost:8000/api/vendor/v1`.
   State in your report which API you tested against.
3. Start the dev server (`bun run start`, port 4200).
4. Drive **Chrome** with your browser-control tooling (ZCode: the `agent-browser` skill /
   `browser-use:control-browser`). Sign in at `/auth/login` with the seeded demo account:
   `demo.vendor@cartjoin.test` / `Cartjoin@12345`, then pick **Northstar Marketplace** in the
   workspace picker.
5. Smoke-walk every sidebar route, the auth pages (login, forgot/verify/reset password,
   select-workspace, no-workspace, accept-invite), the error pages (`/forbidden`, a mistyped
   URL), and `/dev/style-guide`. Each must render, load its data, and log no console errors.

## Phase 2 — Systematic screen matrix (collect evidence before editing)

For **every** screen, exercise and screenshot each applicable combination:

- **Viewports**: 1440×900 desktop, ~820px tablet, 390×844 mobile — plus one slow resize
  between breakpoints to catch layout tears.
- **Themes**: light and dark (`body.dark-theme`, via the customizer).
- **Locales**: English (LTR) and Arabic (RTL) — check mirrored layout, glyph direction,
  truncated/mixed-direction text, date/money formatting per locale.
- **Input**: mouse/touch AND keyboard-only (tab order, visible focus, Enter/Esc in dialogs and
  menus, no focus traps, focus returns to the trigger on close).
- **States**: loading (skeleton, never a spinner), empty, filtered-empty, error, 403 (toast,
  never logout), 404 (not-found state, never logout), disabled controls, and long-content
  overflow (long product names, emails, large amounts).

What to hunt for on every screen:

* **Design-system drift**: hardcoded hex/px/shadow literals, teal literals, per-component
  `dark-theme` forks, `transition: all`, 500 ms `var(--transition)` instead of the token
  durations, decorative perpetual animation, hover movement on non-actionable elements,
  missing `prefers-reduced-motion: reduce` guards.
* **Hierarchy & spacing**: cramped tables/forms, unclear primary action, wall-of-text detail
  pages, page-header/breadcrumb/card patterns that drift from the Admin reference.
* **Responsiveness**: anything that scrolls the *page* horizontally (the only horizontal
  scroll allowed is inside `data-table`'s contained viewport), tables that fail to stack via
  `.tagus-table-cards` on mobile, sidebar/header breaks at tablet width, dialogs taller than
  the viewport, charts that don't reflow, touch targets < 44×44 px.
* **A11y**: icon-only buttons without `aria-label`, missing `<th scope="col">` / table
  `aria-label`, broken field-error wiring (`aria-invalid`, `aria-describedby`,
  `role="alert"`), dark-mode contrast failures (chips, muted text, chart labels), missing
  `alt` text.
* **UX behavior**: 422 responses mapped onto the right fields (including dotted `ar.*` keys),
  filters/pagination reflected in the URL and restored on back-navigation, workspace switcher
  swapping scope without re-login, entity references clickable via `app-entity-link` (plain
  text when the permission is missing — never a broken link, never a 403 on click), export /
  import feedback, notification bell, nav-search, destructive actions confirming properly.
* **Performance**: duplicate or serial API calls where one would do, unthrottled polling,
  missing `track` causing full list re-renders, oversized images in previews, charts
  re-created on every change detection, layout shift during load.
* **Console & network**: errors, warnings, failed requests, unhandled rejections — record the
  URL and the exact message.

Deliverable: a prioritized backlog — **P0** broken/unusable, **P1** clear
UX/a11y/responsive defects, **P2** polish — each item with screenshot paths, affected routes,
and the proposed fix. Shared-component findings first (one fix propagates everywhere), then
the worst individual pages. Present the backlog to me before making the first edit.

## Phase 3 — Fix pass (top-down through the approved backlog)

* **Patch** structurally sound components: tokens, spacing, hierarchy, states, a11y.
* **Port** when a screen is off-system: rebuild it from the closest Admin screen/component,
  adapting only API/permission wiring.
* Work shared components first (`src/app/shared/components/`, `src/app/layout/`) so pages
  inherit the fixes; consolidate duplicated markup/SCSS you encounter along the way.
* Preserve behavior: public component APIs, signals, reactive forms, server-side
  paging/filtering, URL state, permissions, exports, and the `X-Tenant-ID` workspace
  mechanism (`core/interceptors/tenant-identity.interceptor.ts`, workspace store, workspace
  switcher — leave all intact). This is a polish pass, not a behavior rewrite or a feature.
* Keep every `CODING-STANDARDS.md` rule: standalone + `ChangeDetectionStrategy.OnPush` +
  signals, `inject()` only, no `HttpClient` in components, stable `track` on every `@for`,
  skeletons not spinners, the `list-page` scaffold owns loading/empty/error states, money
  stays string end-to-end, every user-facing string through ngx-translate with **en/ar leaf
  parity** (`bun run i18n:merge`; the two catalogues keep an identical leaf count),
  permissions via `*appHasPermission` + keys from `permission-keys` only.
* Do not commit or push unless I ask.

## Phase 4 — Verify like an engineer, then prove it visually

For every change, in `CODING-STANDARDS.md`'s gate order:

1. `node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`
2. `bunx ng build`
3. `bunx ng test --filter "..."` for touched specs — run the **full suite** whenever shared
   code changed; the suite is currently green and must stay green.
4. Re-drive Chrome through the Phase-2 matrix for every fixed screen: capture **after**
   screenshots pairing each **before** one, and confirm the defect is gone with no
   regression in the other theme, locale, and viewport.

Document everything in
`vendor-dashboard-frontend-documentation/features/browser-qa-polish.md`: matrix coverage,
findings with before/after evidence, fixes applied, proposed backend changes, and anything
you could not verify live — stated honestly.

Start with Phase 1 now.
