# CODING-STANDARDS.md — Vendor Dashboard Frontend

The binding conventions of this repository, distilled from what is actually
enforced in code (audited 2026-09-15; re-audited 2026-09-20). See `AGENTS.md`
for repository guidance and `README.md` for architecture and API context.

The backend is the sibling checkout `../CartJoin-Backend`
on the `vendor-api` guard (`/api/vendor/v1`). Workspace-scoped requests
carry an `X-Tenant-ID` header for the selected workspace. Authentication,
account management, invite acceptance, and workspace discovery work without
an active workspace. The header is
attached by `core/interceptors/tenant-identity.interceptor.ts` — a vendor can be
approved on more than one tenant marketplace.

## Design system
- One system only: CartJoin "Noir & Ivory" (design-unification/DESIGN.md) on
  the Tagus port's structure. `src/styles/_cartjoin-tokens.scss` and
  `_cartjoin-material-palettes.scss` are generated — never edit them.
  `src/styles/_tokens.scss` keeps the legacy `--app*` names as aliases of the
  `--cj-*` roles (light at `:root`, dark via `body.dark-theme`). Zero
  hardcoded hex/px/shadow literals in component styles.
- The accent is muted gold (`--cj-accent`: gold-700 `#755825` light,
  gold-300 `#d8b984` dark), shared with the Admin and Tenant dashboards; it
  is ≤10% of a view (primary action, active nav, focus). Status colour is one
  of five tones — success / warning / danger / info / neutral — never a
  rotating hue; unmapped statuses are neutral.
  The two sanctioned exceptions are data-driven runtime colors
  (`[style.background-color]="value.color_hex"`).
- Type: IBM Plex Sans (+ Plex Sans Arabic) 400/500/600 for all UI, IBM Plex
  Mono only for IDs/SKUs/refs. No serif on titles, buttons or names. Scale
  12/13/14/16/18/20/24/30 (`--cj-text-*`); page h1 24/600, body 14.
- Radius: `--cj-radius-xs` 4 (badges, checkboxes) · `sm` 8 (buttons, inputs)
  · `md` 12 (cards, menus) · `lg` 20 (dialogs) · `full` (avatars, pills).
  Spacing on the 4px grid; breakpoints 480/768/1024/1280/1536 via the
  `cj-up` / `cj-down` mixins (the sidebar's off-canvas switch at 1200px is
  the one legacy exception, mirrored in `sidebar.component.ts`).
- Layout uses logical properties (`margin-inline-*`, `inset-inline-*`,
  `text-align: start`); do not add `.rtl-enabled` mirror rules.
- Components consume semantic tokens (`--appBorderColor`), never primitives.
- Overlays (menus, selects, snackbars, dialogs) render in the CDK overlay
  container — style them ONLY via `panelClass` + rules in
  `src/styles/_overlays.scss`. Never `::ng-deep` into overlay content.
- Motion: `--cj-duration-fast` 120ms (hover/press), `base` 200ms (menus,
  toggles), `slow` 320ms (dialogs, route enter) with `--cj-ease-out`; no
  `transition: all`; every animation carries a `prefers-reduced-motion:
  reduce` guard.

## Components
- Standalone, `ChangeDetectionStrategy.OnPush`, signals for local state,
  `computed()` for derived values, `input()`/`output()` — never decorators.
- `inject()` over constructor injection; zero parameter injection.
- No HTTP or business logic in components — feature API services extend
  `CrudApiService<T>`; components receive data and emit intent.
- Every `@for` gets a stable `track` (never `$index` for identity-bearing rows).
- Templates bind only class members (AOT): helpers called from templates must
  be `readonly` fields; config objects passed to inputs must be stable consts.
- RxJS: `takeUntilDestroyed(this.destroyRef)` on every manual subscribe;
  subscribe objects carry both `next` and `error`; lookups degrade gracefully
  (empty list / `#id`), they never toast.

## Loading, empty, error
- Loading is a skeleton (`app-loading-block`), never a spinner.
- Error toasts are assertive and stay until dismissed; success/info fade.
- Use the `list-page` scaffold: it owns loading / error / not-found / filtered-
  empty / empty states. Do not hand-roll state switches in feature pages.
- 404 renders a not-found state (never logout); 403 toasts (never logout).

## Forms
- Reactive forms; submit via `createAsyncFormSubmit`; 422 mapping via
  `mapLaravelErrorsToForm` with dotted-key passthrough (`ar.slug`).
- Field errors: `<p class="app-field-error" id="…-error" role="alert">` with
  `aria-invalid` + `aria-describedby` on the input. `password-field` carries
  its own wiring via its `[error]` input.
- Money is string end-to-end; never `parseFloat` for DECIMAL values.

## Tables & responsive
- `data-table` provides the contained horizontal scroll at EVERY width —
  never scope overflow rules to media queries. Mobile card stack goes through
  `.tagus-table-cards`, not per-page markup.
- Touch targets ≥ 44×44px (WCAG 2.1 AA); icon-only buttons always carry
  `aria-label` (bound `[attr.aria-label]` counts).
- Tables: `<th scope="col">`, table `aria-label`, real thead/tbody (data-table
  does this; cell templates only fill cells).

## i18n & permissions
- Every user-facing string through ngx-translate; en/ar leaf parity is
  mandatory. Both catalogues live in `public/i18n/`; per-feature fragments are
  merged with `bun run i18n:merge`. Adding a key to one locale without the other
  is a defect — the two files currently hold an identical leaf count and must
  stay that way.
- Permissions via `*appHasPermission` and keys from
  `@core/authorization/permission-keys`; never parsed, never invented.
  ⚠️ Those keys and `src/app/domain/enums/*` are *declared* generated, but the
  generator does not exist in this repo yet (`bun run gen:types` points at a
  missing `scripts/generate-backend-types.mjs`; the files are bootstrap copies
  carried over from the clone). Until it is ported, sync them ONLY by re-reading
  each module's `config/vendor_acl.php` / `App/Enums/*.php` in the backend
  checkout, and say so in the commit. Note `permission-keys.ts` deliberately
  keeps two catalogues — `PERMISSION_KEYS` and the additive
  `REFERENCE_SURFACE_PERMISSION_KEYS` — with `AnyPermissionKey` as the union;
  a consumer that accepts either must span both.

## Verification gates (in order)
Bun is the package manager (`angular.json` sets `cli.packageManager: bun`).
Use `bun` / `bunx` — never `npm` or `yarn`.

1. `node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`
   (necessary, NOT sufficient — TypeScript does not type-check Angular
   templates, so a missing component import or a bad binding compiles clean
   here and only fails at `ng build`)
2. `bunx ng build`
3. `bunx ng test --filter "Name1|Name2"` for targeted specs; full suite when
   shared code changed. The suite is green at 154 files / 928 tests — a red
   suite is a blocker, not a warning.
4. Live verification against the dev server (`.claude/launch.json` runs it on
   :4200). The Caddy/:8903/Cloudflare deployment notes that used to sit here
   were inherited from the Tenant dashboard clone and have not been confirmed
   for this app — re-establish them before relying on them.
