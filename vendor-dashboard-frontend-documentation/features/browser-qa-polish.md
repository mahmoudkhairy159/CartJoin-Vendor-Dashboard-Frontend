# Browser-driven QA + UI/UX/responsiveness polish (2026-11-13)

Live Chrome pass over the running app (`ng serve` on :4200, Bun, driven by
agent-browser), executing the mission in `prompt-ui-ux-testing.md` at the repo
root. This is the verification the previous pass
([`ui-ux-polish.md`](./ui-ux-polish.md)) explicitly could not claim: its "Not
performed, and not claimable" list — the `.dot-btn` touch-target span, the
`mat-menu-item` workspace switcher, the returns inspection grid at mobile
width, Arabic end-to-end, the amber hover surface, and the
`--workspace-menu-width` handler — has now been exercised in a real browser.

**Tested against:** the deployed API
(`https://app-cart-join.mahmoud-khairy.com/api/vendor/v1`, as
`environment.development.ts` ships), workspace **Northstar Marketplace**, demo
account `demo.vendor@cartjoin.test`.

**Evidence:** before/after screenshots in `qa-artifacts/shots/`
(untracked; `NN-<page>-<width>-<theme>-<locale>.png` naming, `after` suffix on
post-fix captures).

## Coverage

- All 26 routed surfaces rendered once (light EN desktop baseline), including
  `/forbidden`, a mistyped URL, and `/dev/style-guide`. Zero page errors; the
  only console noise was the (now-fixed) NG01354 warning below.
- Viewports: 1920 / 1536 / 1440 / 1366 / 1280 / 1200 (LTR + RTL at the widths
  the header fix touches) and 390×844 mobile (LTR + Arabic). The 768–1199
  tablet bands were smoke-checked before the fix and were not modified by it
  (their `@media` blocks in `_header.scss` are untouched).
- Themes: light + dark. Locales: English LTR + Arabic RTL, switched through the
  header language menu. Input: mouse and keyboard (`Tab` walk with focus-ring
  inspection, `prefers-reduced-motion` emulation, `Esc` on menus/dialogs).
- Interactions: login, workspace picker menu, nav-search autocomplete, bell
  menu, language menu, filters menu, document upload dialog, add-staff form,
  filtered-empty (search "xyzzy"), empty-form 422 on the product form (form
  alert + per-locale tab error dots), destructive flows deliberately **not**
  exercised against the shared demo tenant.

## High-risk items from the previous pass — verified sound

- `.dot-btn` 44 px target in stacked mobile cards: no overlap with neighbours
  (`08-*-390`).
- Workspace switcher as `mat-menu-item`: 44 px rows, panel width matches the
  trigger (the `--workspace-menu-width` handler fires), RTL positioning correct
  (`11-workspace-menu-open-LIGHT-ar.png`).
- Returns inspection grid at 390 px: the five controls stack cleanly per line
  card; the line label was the only problem (fixed, M1) (`09-return-detail-390`).
- Arabic typography end-to-end and amber hover contrast: clean in both themes,
  both directions (`10-*-ar`).

## Findings and fixes

### P0 — H1: header controls overlapped at 1200–1599 px

`ul.header-right-side` needs ~920 px but got 520–740 px in this range; with
`flex-end` + `nowrap` the first three icon buttons overflowed **left**, on top
of the search pill, in both directions. Two root causes stacked:

1. the Tagus breakpoints jump 1399 → 1600, so **1400–1599 had no rules at all**
   (1440/1536 laptops), and
2. an unconditional "header polish" block later in `_header.scss` forced the
   date chip visible (`display: block`) and reset `li` margins, overriding both
   the ≤1399 hide rule and any earlier media rule (equal specificity, later
   source order).

Fix (`src/styles/_header.scss`): a width-shedding ladder placed **after** the
polish block so it wins the cascade — date chip hidden at 1200–1599 (decorative;
the ≤1399 rule already did this), workspace label truncated at 1200–1599 (the
full name is already the button's `title`), search pill 240/260 px, and the
profile name yields at 1200–1399 (avatar stays; the selector had to mirror the
polish block's `.header-profile-trigger` class to out-specify its
`display: block`). Base-level guards: `app-nav-search` and `li` gained
`min-width: 0` so the pill can shrink instead of colliding.

Verified: 0 overlapping children at 1200/1280/1366/1440/1536 in LTR and RTL, no
horizontal page scroll, date hidden ≤1599, profile text kept at 1400–1599 and
avatar-only at 1200–1399. Evidence: `06-header-*` (before) →
`16-header-fixed-1440-dark-en-after.png` / `16-...-ar-after.png`.

### P1 — M1: mobile table cards glued label to value

`data-table` renders each field as `div > span.tagus-table-card-label +
span.tagus-table-card-value` (inline spans) while `_tables.scss` was written
for stacked blocks — so every stacked card read "BuyerDemo Customer",
"Items3", "OrderSHOWCASE-001-001", in both themes and locales.

Fix (`src/styles/_tables.scss`): the field `div` is now a baseline-aligned
flex row (`gap: 7px`, row separation via `> div + div`), label fixed-width,
value free to wrap inside its own box.

Verified on orders/products/dashboard/returns cards at 390 px, LTR + Arabic
(`17-orders-390-cards-fixed-after.png`, `22-orders-390-ar-cards-after.png`).

### P1 — M2: mobile toolbar — icon-only Filters pill stretched ~243 px

Two compounding layout bugs: `app-filter-bar`'s `flex-basis: 100%` resolved
against the actions cluster (~233 px) because the card header put the title
beside it, and the icon-only pill (`label` hidden by design ≤767 px) still
grew (`flex: 1 1 auto`).

Fix: `_list-toolbar.scss` mobile block wraps the card header so the toolbar
takes a real full-width row; `filter-bar`'s own ≤767 px block keeps the pill
compact (`flex: 0 0 auto`) and lets the search fill the row. Result: one row
`[Filters] [search…]` instead of a stretched empty-looking box
(`18-products-390-toolbar-fixed-after.png`).

### P1 — M3: nav-search dropdown crammed icon + label + section

The autocomplete panel is portaled, so its `.nav-search__hit` row had no rules
anywhere. Added `.nav-search-panel` rules to `src/styles/_overlays.scss` (the
sanctioned overlay path): flex row, 10 px gap, muted icon, section label
pushed to the inline end as muted metadata
(`18-navsearch-fixed-1440-after.png`).

### P2 — small UX polish

- **P2a** `notification-inbox`: "Mark all as read" now disables when the
  visible page has no unread rows (`hasUnread` getter + `[disabled]`).
  Verified live on the empty inbox (`19-notifications-markall-disabled-after.png`).
- **P2e** `avatar-field`: with no display name to shorten (a logo field), the
  preview rendered `personInitials`' bare `"??"`-style placeholder and read as
  a broken image. Now a media glyph (`ri-image-line`), initials still render
  when a name exists (`19-vendor-profile-avatar-glyph-after.png`).
- **P2f** dashboard KPI hint copy `dashboard.widgets.basis.current` shortened in
  both locales ("Right now — the period does not change this" →
  "Live data — not period-scoped" / "بيانات مباشرة — لا تتأثر بالفترة
  الزمنية"); it wrapped to four lines in the KPI column.
- **P2g** previous-pass follow-ups closed: the dashboard's `::ng-deep` into
  `dashboard-tile` is replaced by a component-scoped `[flushContent]` input
  (`[flat]` on `app-stat-card` already existed — that follow-up was stale);
  the duplicated global `:focus-visible` ring (`styles.scss` + `_motion.scss`)
  is now declared once, on the semantic focus-ring tokens, with the radius
  carried over; the two uppercase `#14B8A6` literals in `styles.scss` now read
  `var(--appPositiveColor)` / `var(--appPositiveSoftColor)` (the neighbouring
  `#ee368c` pink literals are Tagus legacy negative colours — left, same as the
  prior pass).

### Regressions found in the freshly pulled commits (fixed, since a red suite is a blocker)

- **`nav.config.spec`** failed: `/brands` and `/categories` gate on
  `CATALOG_REFERENCE_PERMISSION_KEYS`, a third additive catalogue the spec's
  known-keys set did not span. The set now includes it.
- **`document-upload-dialog`**: the file-drop-zone migration dropped the
  accepted-formats/size-cap hint (the `fileHint` key was deleted from both
  catalogues and `hintKey=""` passed), and its spec still asserted the old
  testids. Restored the hint paragraph and the `fileHint` key (en + ar), and
  added `inputDescribedBy` to `app-file-drop-zone` so the dialog can link the
  hint to the encapsulated native input (`aria-describedby` verified live:
  `20-document-dialog-hint-after.png`). The filename echo test now reads the
  zone's own preview name.
- **`inventory-views.spec`** type error: the balance factory predates
  a57e462's `location_name`/`location_code` model fields; its variant-cell
  assertions also predate the product-name fallback. Updated both to the
  shipped behaviour.
- **NG01354 console warning on the staff form**: `password-field`'s inner
  `[ngModel]` tried to register with the host `FormGroupDirective`. The inner
  input is now `ngModelOptions: { standalone: true }` — the component owns its
  value through inputs/outputs. Verified live: zero warnings with the
  add-staff form open.

## Second pass (re-review + re-test, 2026-11-14)

The full diff was re-reviewed and the whole matrix re-driven. Two findings:

1. **The header ladder had a dark-mode-only hole.** Two Tagus dark variants
   (`.header-area.component-dark-theme`, `.header-area.dark-header`) re-set the
   search pill to `width: 300px` with a 4-class selector — exactly
   out-specifying the 3-class ladder rules, so in **dark** appearance at
   1200–1599px the pill stayed wide and the language button overlapped it by
   ~17px. The first pass missed this because its re-verification ran in light
   (the theme had been toggled earlier in that session and persists in
   localStorage); a fresh session defaults to dark, which is how the second
   pass caught it. Fix: the dark blocks now carry colours only — no width — so
   the same theme-agnostic ladder governs both appearances (the 300px they set
   equalled the light base value anyway, so nothing else changes visually).
   Re-verified: 0 overlap at 1536/1440/1366/1280/1200 in dark, light, and
   dark-RTL; dark pill colours intact (`23-header-*-after2.png`).
2. **Dead rules from the first fix removed**: a `margin-right: 12px` on the
   ladder's `li` (the polish block's `margin-right: 0` + gap always outranked
   it) and a 200px workspace-label cap in the 1400–1599 refinement (the
   after-polish 170px cap always won). Both dropped; comments corrected to
   name where each rule must live to survive the cascade.

Testing note: mid-pass the deployed API went down (CORS preflight 530), so the
re-test ran against the **local seeded backend** (`php artisan serve` +
Laragon MySQL; the demo accounts needed `DemoAccountsSeeder` run once locally).
`environment.development.ts` was switched to `http://localhost:8000` for that
window and **restored to the deployed URL afterwards**. The local Northstar
workspace has no data fixtures (0 products/orders), which additionally
exercised the true-empty states and the empty-form 422 on the product form —
both correct (`26-*`, `27-*` evidence). Everything else re-verified live:
mobile card rows and one-row toolbar, nav-search hit layout, document-dialog
hint + aria wiring, disabled mark-all, avatar glyph, KPI `flushContent`,
console clean.

Gates after the second pass: `tsc` clean, `ng build` exit 0 / no budget
warnings, full suite **872/872**.

## Third pass (re-review + re-test, 2026-11-14)

Review scope this time: the untested customizer/header variants, consumers of
every changed shared component, and an axe-core audit (via agent-browser
`a11y`, axe 4.12.1) across dashboard, orders, products, vendor-profile and
notifications.

**Fixed:**

- **Profile button lost its accessible name at 1200–1399px.** The first pass
  hid `.profile-copy` with `display: none` — but that copy is the profile
  trigger's only accessible name (the avatar is `aria-hidden`), so the button
  became an unnamed icon. Now visually hidden with the exact sr-only technique
  the ≤767px block already used (`position: absolute` + 1px box +
  `clip-path`), so the name stays announced. Verified at 1280px: accessible
  name intact, box collapsed, width reclaimed.
- **Breadcrumb links relied on colour alone** (axe `link-in-text-block`,
  *serious*, every page): muted links distinguished only by a hover colour
  change. Added a quiet underline (`text-decoration` + 3px offset, muted
  decoration colour) to `.breadcrumb-card` links — axe passes went 47 → 48 and
  the violation is gone (`30-breadcrumb-underline-after3.png`).

**Verified sound — customizer/header variants that had never been driven
live:** `dark-header` (colours intact, ladder widths apply, 0 overlap at
1440/1280), `hide-sidebar` (header at x=85, 0 overlap), `right-sidebar` +
`hidden` + `dark-header` combined (0 overlap, no horizontal scroll), and the
burger-collapsed `.active` state at 1280. Also confirmed `avatar-field` has a
single consumer (the logo field, which passes no display name — the glyph
fallback is the intended path) and that the ≥1600px block sets no search width
(so the dark-width removal cannot change ≥1600 rendering).

**axe findings recorded, deliberately not fixed here:**

- `heading-order` (moderate, *every* page): page `h1` → card `h5` skip. That is
  Tagus's structural pattern (`h5` carries the card-title styling globally);
  fixing it means a heading-level input on the shared tiles/cards with CSS
  carrying the current look — a design-system decision, not a polish edit.
- `aria-allowed-role` (minor): the sidebar is `<aside role="navigation">`.
  Cleaner as `<nav>`, but the sidebar SCSS may target the `aside` element —
  one small follow-up of its own.
- `color-contrast` *incomplete* (needs manual eyes): chart axis labels and the
  period-toggle labels, where axe cannot determine the effective background.

Gates after the third pass: `tsc` clean, `ng build` exit 0 / no budget
warnings, full suite **872/872**, `environment.development.ts` restored
(no diff). The deployed API remained down (530) for this pass too, so live
testing again used the local seeded backend; toggles were reset to defaults
afterwards.



## Fourth pass (re-review + re-test, 2026-11-14)

Coverage this time: axe audits of the surfaces the third pass did not reach
(product create form, vendor-staff, the guest login and select-workspace
screens), a keyboard-only flow, and the `inputDescribedBy` consumers.

**Fixed:**

- **Active language pill unreadable in dark appearance** (axe colour-contrast,
  *serious*, every auth screen): the dark override set white text on the
  pale-amber brand tone (about 1.9:1; the light theme's dark-amber-on-white
  variant passed at 6.7:1, which is why earlier light-theme runs never saw it).
  The dark pill now uses the accent fill with the on-accent ink token
  (6.74:1 measured live). Login audits **0 violations** after the fix.
- **Auth pages had no level-one heading** (axe page-has-heading-one): the
  auth-card title was an `h2`. Now an `h1` at the same 26px/21px sizes (the
  component styles carry the scale), still the focus target on mount.
- **Entity selects carried two labels** (axe form-field-multiple-labels,
  Brand and Categories on the product form): the floating `mat-label` plus the
  outer `label for` both pointed at the input. The placeholder moved onto the
  input itself (the component's own compact mode already worked that way),
  which also retires the MatAutocomplete float-label stacking workaround.
  Verified live: one label per input, placeholder renders in EN and AR
  ("اختر قيمة"), caret intact, spec updated to the new intent.
- **Unnamed progressbars on the product form** (axe aria-progressbar-name,
  *serious*, 2 nodes): the loading spinners inside `entity-select` and
  `location-picker-dialog` are now `aria-hidden` — decorative, with the input
  announcing its own busy state (`entity-select`'s input already did;
  `location-picker`'s gained `aria-busy`).

**Keyboard flow verified:** Enter submits the login form; opening the document
upload dialog by keyboard moves focus to the dialog's close button (first
stop); Escape closes it and returns focus to the "Upload document" trigger.

**Checked, no action:** `file-drop-zone` consumers render no stray
`aria-describedby` when `inputDescribedBy` is unset; no feature projects the
filter-bar view-options slot, so the mobile one-row toolbar never hosts two
pills; the repo is not prettier-clean at HEAD (untouched files fail too), so
no `--write` churn was introduced. One RTL colour-contrast flag on the
notifications page did not reproduce on re-run (mid-load capture, like the
earlier landmark race).

Gates after the fourth pass: `tsc` clean, `ng build` exit 0 / no budget
warnings, full suite **872/872** (entity-select spec updated to the new
placeholder/label intent), `environment.development.ts` restored. The
deployed API was still down (530); testing again used the local seeded
backend, and all local servers (Laragon MySQL, `php artisan serve`, ng serve)
were shut down afterwards.

## Fifth pass (the recorded systemic items, 2026-11-14)

With the per-page axe findings down to the two systemic ones, this pass took
them on.

**Fixed:**

- **heading-order (moderate, every page) — resolved.** Card titles were
  `h5` elements directly under the page `h1`. The Tagus type scale ships
  `.h1`-`.h6` utility classes (grouped with the element selectors), so the
  promotion is visual-neutral: entity-card and dashboard-tile titles are now
  `h2 class="h5"`, the embedded data-table title `h3 class="h5"` (it sits
  under the card h2), and inline-state titles `h3 class="h5"` (state blocks
  under their card). The first iteration surfaced the inline-state skips —
  exactly the predicted cascade — and the second cleared them. axe:
  dashboard **0 violations**, orders **0** (was 2), notifications **0**
  (was 2). Screenshots confirm the titles render pixel-identical
  (`34-*.png`); 56 specs across the touched components pass, including the
  dashboard heading spec.
- **aria-allowed-role (minor) — resolved.** The sidebar is now a
  `<nav class="sidebar-area">` (navigation landmark natively) instead of
  `<aside role="navigation">`; no bare `aside` selectors exist in the
  styles, so the swap is styling-neutral. Verified live: labelled navigation
  landmark, zero `<aside>` elements remain.

**Settled:** the axe *incomplete* colour-contrast list (period-toggle labels,
chart axis labels) was measured manually through computed styles — 7.2:1 to
16:1 against their effective backgrounds. All pass; axe simply could not
determine the overlaid backgrounds.

Gates after the fifth pass: `tsc` clean, `ng build` exit 0 / no budget
warnings, full suite **872/872**, `environment.development.ts` restored.
Testing again used the local seeded backend (deployed API still 530); all
local servers stopped afterwards.

## Sixth pass (selected-category chip contrast, 2026-11-14)

**Reported bug:** on the product form's Categories multi-picker, the selected
category chip ("#17" with its remove button) rendered dark-red text on the
dark chip surface — well below WCAG AA.

**Root cause (two layers):**

1. `.entity-multi-picker__chip` declared no `color` of its own, so the chip
   inherited whatever ink its ancestor context carried (on the edit screen, a
   validation-error context paints `--dangerColor`).
2. That token had **no dark-theme value**: `--dangerColor: #be123c` is a
   light-theme rose (6.3:1 on white) that measures **~2.7:1** on the dark
   chip — the same missing-override defect the Bootstrap-shaped `infoColor`
   had before its Wave-1 fix, present in the rest of the legacy Tagus
   semantic set.

**Fix (at the source):**

- `src/styles/_tokens.scss`: the dark theme now aliases the legacy semantic
  set to the app's dark-tuned tokens — `--dangerColor: var(--appNegativeColor)`
  (6.67:1), `--successColor: var(--appPositiveColor)` (7.66:1),
  `--warningColor: var(--appCautionColor)` (6.11:1),
  `--secondaryColor: var(--appMutedTextColor)` (8.2:1). This covers every
  danger/success/warning/secondary read across 17 files plus ~23 inline
  `var(--dangerColor)` usages, not just the chip.
- `entity-multi-picker.component.ts`: the chip now sets
  `color: var(--appTextColor)` explicitly, so no ancestor context (validation
  error, alert tone) can bleed its ink into chips again.

**Verified live** (local seeded backend; Northstar, product form):

- dark chip: `rgb(185, 180, 170)` on `rgb(27, 27, 30)` = **8.32:1**; remove
  button same ink; light chip 6.41:1.
- Reproduced the reported scenario by injecting `color: #be123c` on the
  picker's parent: the chip kept its explicit ink (8.32:1) — immune.
- `--dangerColor` probed in both themes: dark `rgb(251, 113, 133)`
  (lightened rose), light `rgb(190, 18, 60)` — alias confirmed.
- Danger alert (form 422) renders the dark-tuned rose over its 16% tint
  (~5.9:1 composited; the token comment records 6.67:1 against the card).

**Audit of the same bug class (chips, badges, tags, colored labels):**

- `filter-bar__chip` (active filter chips): explicit `var(--appTextColor)` on
  `--appControlSurfaceColor` — sound in both themes.
- `status-chip`: soft-background + ink token pairs
  (`app*SoftColor` + `app*Color`), all dark-tuned with verified contrast —
  sound; no hand-rolled badge markup found in feature templates (the
  `badge.text-bg-light` Bootstrap pill was already restyled by the earlier
  audit).
- Token-set diff (light vs dark declarations in `_tokens.scss`): **zero
  light-only tokens remain** after this pass — every declared token now has a
  dark value, so the class of bug cannot recur through a missing override.

Scope note: this pass ran while a separate in-progress change
(`status-timeline` / `actor-reference`, order-detail and product-views edits)
was being written in the same working tree by another session. Those files
were not touched; their mid-write state broke `ng serve` twice (transient
vite overlays) and leaves two red specs (`catalogue.spec` — the WIP
references `products.columns.createdAt`, which is not in the catalogues yet —
and a product-detail tab-stamping test). Both are theirs to finish.

## Seventh pass (payout settlement reference, 2026-11-14)

The payout detail Settlement fact (and header subtitle) read `#1`: the
vendor PayoutResource carried only `settlement_id`. Fixed with the repo
precedent (Shipment embeds `order {id, order_number}`):

- backend (`CartJoin-Backend` b1313ac7): `Vendor/PayoutResource` embeds
  `settlement {id, settlement_number}` via `whenLoaded(settlement)`,
  eager-loaded on index and show alongside `currency` (both belongsTo).
- frontend (1c90d74): the fact link and the header subtitle label with the
  settlement number (`SETTLE-SHOWCASE-006-001`), falling back to `#id`
  when the embed is absent; i18n adds
  `settlements.payouts.detail.settlementSubtitleNamed` (en/ar parity).

**Verified:** the embed measured live in the API response; 3 new
payout-detail specs cover the named label, the `/settlements/:id` link,
and the no-embed fallback (all green). Browser-level confirmation of the
rendered text was blocked this pass — a separate session was actively
refactoring order/invoice/product surfaces in the same tree and it did not
compile while they worked (errors attributed entirely to those files;
zero in the files this pass touched). The code path is the one the specs
pin, so the rendered label follows the embed this pass verified at the
API boundary.

## Eighth pass (unified row actions, 2026-11-14)

The Actions columns had four different hand-rolled implementations: 12
identical `mat-button` + eye-icon + per-feature 'View' copies (the two
screenshots: 'View' vs 'View details'), an icon-only 'dot-btn' on
orders, gray buttons on notifications, and per-tab markup in the
vendor-profile tabs. Unified at the source:

- new shared `app-row-action` (link mode + button mode, `testId`,
  `ariaLabel`, `disabled`, `clicked` output, eye-icon default) — every
  single-action Actions cell now renders through it;
- copy unified on one shared key `common.view` (en 'View' / ar 'عرض'),
  replacing the 12 per-feature view keys as the referenced label (the old
  keys stay declared; removing them is separate churn);
- orders moved from an icon-only dot-btn to the same visible-label link
  (its number-context aria-label preserved);
- notifications moved its Open link and Mark-as-read button onto it (the
  button mode covers the disabled + clicked contract);
- the multi-action dot-btn menus (products, pricing, addresses,
  payout-accounts) deliberately stay — one consistent menu pattern for rows
  with several actions.

Note: this pass ran while another session was refactoring order/invoice/
core-config surfaces in the same working tree; commits here deliberately
stage only the files this pass owns.

## Verified sound, left alone

Status chips, skeletons, empty/filtered-empty/error/404/403 states, form 422
mapping with per-locale tab error dots, entity links, pagination labels,
bell/user/apps menus, RTL glyph mirroring, pagination and date formatting in
Arabic, `prefers-reduced-motion` (no errors while emulated), workspace switch
without re-login.

## Open items (need a decision or a backend change — not done here)

1. **M4 — inventory adjustment asks for a raw numeric "Variant ID".** The repo
   itself documents why (`inventory-views.ts`): there is no vendor-scoped
   variant lookup. Proposal: a vendor-scoped variants index on the
   `vendor-api` guard (`GET /variants?productId=` or an embedded variant list
   on the vendor product resource), then swap the input for
   `app-entity-select`. The same lookup unblocks real filters for
   `variantId`/`productId`/`locationId` on the balances list.
2. **Floating customizer FAB overlaps content on mobile** (cards/table rows;
   `08-*`, `09-*`). Hiding it <768 px would strand the layout options (the
   header moon/sun toggle already covers theme). Needs a product call:
   relocate into the footer/user menu on small screens, or accept the overlap.
3. **P2d — form pages state the title three times** (breadcrumb, `h1`, card
   `h2`). A pattern decision (drop the card heading?) across ~15 form pages.
4. **Settlement list "Net amount" renders without a currency** while orders
   show `EGP` — needs the currency embed on the vendor settlement *list*
   resource (the detail embeds already landed).
5. Tablet bands (768–1199) and a second workspace (switching) were not
   re-verified after the header fix; their `@media` blocks are untouched by
   this pass.

## Verification performed

- `tsc -p tsconfig.app.json --noEmit`: clean.
- `bunx ng build`: exit 0, no budget warnings.
- Full suite: **872 passed (146 files)** — including the 2 failing specs the
  pull landed with, now fixed, and the new specs: inbox mark-all disable/enable
  (2), avatar-field preview fallbacks (2, merged into the existing spec file),
  dashboard-tile `flushContent` (3, new spec file).
- i18n: leaf parity intact (catalogue spec), `fileHint` restored on both sides.
- Live re-verification of every fixed screen at the widths/themes/locales the
  fix touches, with before/after pairs in `qa-artifacts/shots/`.

Not committed; `qa-artifacts/` and `prompt-ui-ux-testing.md` are untracked and
can be committed or discarded with the code.
