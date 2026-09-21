# Vendor Dashboard — frontend documentation

Per-topic guides for the Angular **Vendor Dashboard**: the back office a marketplace
vendor's staff sign into. Angular 22, standalone, zoneless, Vitest, talking to the Laravel
`vendor-api` guard at `/api/vendor/v1`.

Every doc here is verified against backend source — route files, controllers, resources,
filters, ACL configs — in the sibling checkout
`../Laravel-Multitenancy-Ecommerce-Single-DB`. Where the backend's own prose docs and its
code disagree, these files follow the **code** and say so.

## Conventions referenced throughout

- **Workspace scoping.** Unlike the Admin dashboard (which must never send a tenant
  scope) and unlike the Tenant dashboard (whose tenant is a JWT claim), a vendor may be
  approved on several tenant marketplaces. Every authenticated request except login /
  refresh-token / password-recovery / `tenant-workspaces` carries an `X-Tenant-ID` header
  for the selected workspace, attached by `core/interceptors/tenant-identity.interceptor.ts`.
- **Money is a string end-to-end.** DECIMAL values are never `parseFloat`ed, never passed
  through a number pipe that would round or regroup them.
- **Permission keys** come from `@core/authorization/permission-keys`, which holds two
  catalogues — `PERMISSION_KEYS` and the additive `REFERENCE_SURFACE_PERMISSION_KEYS` —
  unioned as `AnyPermissionKey`. See the ⚠️ note in `CODING-STANDARDS.md`: the generator
  these files claim to come from does not exist in this repo yet.
- **404 renders a not-found state** (never a logout); **403 toasts** (never a logout).
- **Design system**: the Tagus port, amber brand accent, all values tokenised in
  `src/styles/_tokens.scss`. The **Admin Dashboard** is the finished reference
  implementation for anything visual.

## Contents

- [features/ui-ux-polish.md](features/ui-ux-polish.md) — the app-wide design audit, the
  backlog it produced, and every change made under it
- [features/relationship-navigation.md](features/relationship-navigation.md) — which
  entity references are clickable, which deliberately are not, and why
- [frontend-implementation-plan.md](frontend-implementation-plan.md) — §14 carries the
  open questions and verified backend gaps
