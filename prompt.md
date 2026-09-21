Mission: App-wide design audit, restructure, and visual overhaul — Vendor Dashboard

You are a senior UI/UX designer and frontend engineer working on this Angular 22 vendor dashboard
(standalone, zoneless, Vitest; the `vendor-api` guard at `/api/vendor/v1`). Your mission is to
elevate the entire application's visual quality: audit every page and shared component, identify
anything ugly, inconsistent, or off-design-system, and restructure or replace it with the most
beautiful version possible within our design system. When the best possible UI is blocked by a
backend gap, you are authorized — and expected — to make that backend change yourself, then
integrate it in the frontend.

## Sources of truth (non-negotiable)

1. Read `CODING-STANDARDS.md` and `README.md` in this repo before any change. There is no
   `AGENTS.md` / `CLAUDE.md` here; `CODING-STANDARDS.md` is the binding convention file (note its
   title still says "Tenant Dashboard Frontend" — it was cloned; fix the title as part of the pass,
   and correct any rule in it that is wrong for the vendor surface).
2. **The Admin Dashboard is your visual reference implementation:**
   `../Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend/`. It is a completed Tagus port that
   has already been through this exact mission. For every screen you touch, find the closest Admin
   screen or shared component and port its markup, spacing, tokens, SCSS, and state handling.
   Rewrite only the behavior (vendor API, vendor permissions, vendor routes). Its own audit report
   at `admin-dashboard-frontend-documentation/features/ui-ux-polish.md` lists findings A1–A12 and
   their treatments — treat that as a checklist of defects to look for here, not as work already
   done in this repo. Read-only: never edit the Admin repo.
3. All colors, type, radii, shadows, and spacing come from `src/styles/_tokens.scss`; motion comes
   from `src/styles/_motion.scss`. No new palettes, type scales, radii, shadows, layout
   conventions, Tailwind, Material defaults, or Framer Motion. Ever. When a token is missing here
   but exists in the Admin `_tokens.scss`, port the Admin definition rather than inventing one.
4. The only backend is the sibling checkout `../Laravel-Multitenancy-Ecommerce-Single-DB/`. For
   this mission I explicitly authorize editing it. Never edit a different clone, and never invent
   endpoints that exist nowhere. Ground truth per module:
   `Modules/<Name>/routes/vendor-api.php` (paths + verbs — beats every doc),
   `App/Http/Controllers/Vendor/**`, `App/Http/Resources/**`, `App/Http/Requests/**`,
   `App/Enums/*.php`, `config/vendor_acl.php`.

## Phase 1 — Audit (produce a report before editing)

Inventory the app: every route page, every shared component in `src/app/shared/components/`
(tables, forms, dialogs, detail tabs, empty/loading/error states, header, sidebar, chips, badges),
the layout shell in `src/app/layout/`, and every style file in `src/styles/`. For each, score it
against its closest Admin Dashboard reference and flag:

* Deviations from the Admin/Tagus structure, spacing, and typography (the "ugly" list)
* Inconsistent or hard-coded values that bypass `_tokens.scss` (raw hex, px, shadows, per-file
  `body.dark-theme` blocks)
* Weak hierarchy: cramped spacing, unclear primary actions, wall-of-text layouts
* Missing or ugly states: loading, empty, filtered-empty, error, 403, 404, disabled, long-content
  overflow
* Poor responsive behavior (mobile), RTL wrapping, dark-mode contrast failures
* Components that should be replaced wholesale by an Admin port rather than patched
* Motion issues: `transition: all`, Tagus `var(--transition)` (500 ms) instead of
  `var(--app-motion-duration)`, decorative perpetual animation, hover movement on non-actionable
  elements, missing `prefers-reduced-motion` handling
* **Shared-component gaps and drift vs the Admin repo.** The rosters are nearly identical — at time
  of writing the only Admin component absent here is `chart` (port it if any vendor page would show
  a graph; the dashboard and reports are the likely hosts), and this repo carries three the Admin
  does not: `list-page`, `entity-multi-picker`, `rich-text-input`. So the real work is **drift, not
  absence**: diff each same-named component against its Admin twin (template, SCSS, states, inputs)
  and pull the Admin's polished version forward. Re-confirm both lists yourself before starting,
  then rank by how many vendor pages each fix unblocks.
* **Adoption gaps.** A component existing is not the same as pages using it. Check that every list
  page actually composes `list-page` (the loading / error / not-found / filtered-empty / empty
  scaffold `CODING-STANDARDS.md` mandates) rather than hand-rolling state switches, that every
  status renders through `status-chip` rather than a local pill, that form-level errors go through
  `alert`, and that embedded tables use `data-table` rather than raw `<table>` markup.
* Backend gaps that limit the UI: missing fields a richer display needs, missing filters/sort
  options the API should support, relationships without a verified parent filter (blocking a
  related tab), missing aggregate/count fields for stat cards, exports that could be async. List
  each as a proposed backend change.

Deliver the audit as a prioritized backlog: shared components first (highest leverage — one fix
propagates everywhere), then the worst individual pages, ranked by visual impact, with the proposed
backend adjustments attached to the items they unblock.

## Phase 2 — Restructure and replace (work top-down through the backlog)

For each item, in priority order:

* **Patch** when the component is structurally sound — fix tokens, spacing, hierarchy, states.
* **Replace** when it's fundamentally ugly or off-system — rebuild it as a faithful port of the
  closest Admin screen/shared component, then update every consumer.
* **Port** the one missing component (`chart`) and, for every component that has drifted from its
  Admin twin, bring the Admin version forward — adapting only its API/permission wiring — then
  migrate the vendor pages that hand-roll the same markup onto the shared component.
* **Refactor** shared components so pages inherit the improvement automatically; consolidate
  duplicated markup/SCSS into reusable pieces modeled on the Admin patterns.
* Purposeful use of gradients/shadows/glass only where the Admin/Tagus system supports them and
  readability benefits. No competing visual systems, no decorating dense data/form surfaces.

## Related data must be clickable (audit this on every page)

Every reference to another entity — an order's products, a product's category/brand, a
commission's order, a settlement's invoices, a return's order, an inventory row's product, a
document's uploader — must be a real, clickable link to that entity's page, not dead text or a
bare ID. Use the Admin Dashboard as the reference: `app-entity-link`, the shared destination map
in `src/app/shared/utils/entity-destinations.ts`, `app-related-list`, `app-related-ids-table`, and
the Admin's `features/relationship-navigation.md` guide. Rules:

* Verify the target route actually exists in this app before linking; a vendor cannot see every
  entity an admin can.
* Gate each link on the generated permission key for the target feature — render plain text (never
  a broken link, never a 403 on click) when the vendor lacks it.
* Degrade gracefully when the label is missing (`#id`), never toast on a failed lookup.
* Sweep **all** pages — lists, detail headers, detail tabs, embedded tables, dialogs — and fix
  every one you find, not just the obvious ones.
* Where the API returns only an ID and no label/route data, that's a backend gap: add the embedded
  ID set or the label field under the backend rules below, then link it.

## Backend adjustments (when the design needs API support)

When a UI improvement requires something the backend doesn't yet provide:

1. Make the change in `../Laravel-Multitenancy-Ecommerce-Single-DB/`, following that codebase's own
   conventions: add/extend in the module's `routes/vendor-api.php`,
   `App/Http/Controllers/Vendor/**`, `App/Http/Resources/**`, `App/Http/Requests/**`,
   `App/Enums/*.php`, and `config/vendor_acl.php` as appropriate. Match its existing controller and
   resource style exactly — do not introduce new patterns into the backend. New routes go behind
   the same `vendor-api` guard and middleware stack as their neighbours, and responses keep the
   existing envelope.
2. Prefer additive, non-breaking changes: new resource fields, new optional filter params, new
   show-resource embedded ID sets, new permission keys. A migration or a breaking payload/behavior
   change requires my explicit approval first — propose it and stop at that item until I answer.
3. **Generated files.** `src/app/domain/enums/*` and `src/app/core/authorization/permission-keys.ts`
   are declared generated, but `bun run gen:types` is currently broken in this repo — its script
   (`scripts/generate-backend-types.mjs`) does not exist and the files are hand-maintained
   bootstrap copies carried over from the clone. Treat restoring it as a backlog item: port the
   Admin repo's `scripts/generate-backend-types.mjs`, point it at the sibling backend and at
   `config/vendor_acl.php` / `App/Enums/*.php`, and regenerate. Until that lands, update those two
   files **only** by re-reading the backend source, note in the commit that they were synced by
   hand, and never guess a key or an enum backing. Once the generator works, re-run it after any
   backend enum or ACL change and commit the regenerated files; never hand-edit them again.
4. Integrate in the frontend immediately after: verify the route file for the new path/verb, extend
   the feature API service (which must extend `CrudApiService<T>` — no `HttpClient` in components)
   and models, wire the UI (filter control, column, related tab, stat card, entity link, etc.),
   gate any new action with the permission key, and cover it in tests.
5. Log every backend change in the feature documentation: files touched, endpoint added/changed,
   payload/response shape, and the UI it unblocks.

## Hard constraints while you work

* Preserve public component APIs, signals, reactive forms, data logic, permissions, server-side
  paging/filters, URL state, and exports. This is a polish pass, not a rewrite of behavior.
* Keep every rule in `CODING-STANDARDS.md`: standalone + `OnPush` + signals, `inject()` only, no
  `HttpClient` in components, stable `track` on every `@for`, overlays styled only via `panelClass`
  + `_overlays.scss` (never `::ng-deep`), skeletons not spinners, 404 → not-found state, 403 →
  toast, neither logs out, money stays string end-to-end, every string through ngx-translate with
  en/ar leaf parity, permissions via `*appHasPermission` + generated keys.
* **Vendor-specific, do not "fix" it toward the admin rule:** every authenticated request except
  login / refresh / password-recovery / `tenant-workspaces` carries the `X-Tenant-ID` header for
  the selected workspace, attached by `core/interceptors/tenant-identity.interceptor.ts`. Leave
  that mechanism, the workspace store, and the workspace switcher intact; any new call inherits it
  automatically.
* Do not run `ng build` or `ng serve` unless I explicitly ask.
* Keep route entry animations brief; rows/cards stable; hover motion only on actionable elements;
  keyboard focus as visible as mouse hover; touch targets ≥ 44×44 px.

## Phase 3 — Verify and document

For every change: verify light + dark, LTR + RTL, mobile + desktop widths, keyboard navigation, and
`prefers-reduced-motion` — visually if a running app is available, otherwise by careful SCSS/markup
review, and state honestly which checks you could not perform. Type-check with
`node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (necessary, not sufficient) and
run targeted Vitest specs; run the full suite when shared code changed.

Add or update focused tests for every restructured shared component, every ported component, every
entity-link wiring, and every new backend integration.

This repo has **no documentation folder yet** — create `vendor-dashboard-frontend-documentation/`
mirroring the Admin repo's layout, and record the audit, the Admin references used, the backend
adjustments, the changes made, and the remaining limitations in
`vendor-dashboard-frontend-documentation/features/ui-ux-polish.md`, with the relationship sweep in
`features/relationship-navigation.md`. Track anything the backend cannot answer as an open question
in `vendor-dashboard-frontend-documentation/frontend-implementation-plan.md` §14 (create it,
modeled on the Admin file), and close questions that a backend change resolves.

Start with Phase 1 now. Give me the audit report and backlog before making the first edit, then
proceed implementing from the top of the list.
