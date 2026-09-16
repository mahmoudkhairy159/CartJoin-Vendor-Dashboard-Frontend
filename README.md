# Vendor Dashboard

The back office a marketplace vendor's staff sign into, for the multitenant e-commerce marketplace.
Angular 22, standalone and zoneless, talking to the Laravel `vendor-api` guard at `/api/vendor/v1`.

Cloned from the sibling Tenant Dashboard's tooling/architecture (same stack, shared components, and
conventions) — see `C:\Users\mahmo\.claude\plans\angular-multitenancy-ecommerce-vendor-da-enumerated-squirrel.md`
for the Phase 1 implementation plan and rationale.

## Prerequisites

- [Bun](https://bun.sh) 1.3 or newer
- The Laravel backend checked out as a **sibling directory**:
  `../Laravel-Multitenancy-Ecommerce-Single-DB`

The backend is not a runtime dependency — the dev build talks to a deployed API — but the type
generator reads it, so `bun run gen:types` needs it present.

## Setup

```bash
bun install
```

```bash
bunx ng serve
```

The dev server runs on `:4200` and calls the API absolutely and cross-origin; the URL lives in
`src/environments/environment.development.ts`. The production build uses a same-origin relative root.

## Scripts

| Command | What it does |
|---|---|
| `bunx ng serve` | Dev server |
| `bunx ng build` | Production build |
| `bunx ng test` | Vitest suite |
| `bun run gen:types` | Regenerate enums and permission keys from the backend (not yet adapted for the `vendor-api` guard — see Phase 1 plan §6) |
| `bun run i18n:merge` | Merge per-feature i18n fragments into the two catalogues |

## Structure

```
src/
  app/
    core/      api client, auth (session + workspace stores), authorization, guards, interceptors, i18n, theme, uploads
    domain/    models/ (hand-written)  enums/ (generated — currently a bootstrap copy, see §6 of the plan)
    layout/    shell: sidebar, header, nav search, notification bell, page header, workspace switcher
    shared/    reusable components, form helpers, list utilities, pipes, validators
    features/  one folder per feature area
  styles/      design tokens and shared SCSS partials
  testing/     shared spec fixtures and stubs
public/i18n/   en.json, ar.json
scripts/       code generation and i18n tooling
```

## Tenant workspace scoping

Unlike the Tenant Dashboard (which never sends a tenant scope because the acting tenant is a JWT
claim), a vendor can be approved to sell on **multiple** tenant marketplaces. Every authenticated
request except login/refresh/password-recovery/`tenant-workspaces` carries an `X-Tenant-ID` header
for the vendor's currently-selected workspace (`core/auth/workspace.store.ts`), attached automatically
by `core/interceptors/tenant-identity.interceptor.ts`. The active workspace is chosen post-login (auto-selected
if there's only one) and persisted per vendor admin.

## Phase 1 scope

Auth (login, password recovery, workspace selection), Dashboard, Vendor Profile/Settings (org profile,
addresses, documents, payout accounts), Products (CRUD + submit-for-review), Orders (list/detail/status-update).
Later phases add Inventory, Returns, Refunds, Shipping, Commission, Settlements, Invoices, Reviews, Reports,
Notifications, and staff/roles management.
