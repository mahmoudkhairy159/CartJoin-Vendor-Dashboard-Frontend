<div align="center">

<img src="public/cartjoin-mark.svg" width="64" height="64" alt="" />

# CartJoin — Vendor Portal

**Where vendors sell across tenants — products, inventory and payouts in one workspace.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-vendor--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/CartJoin-Backend)
[![Live](https://img.shields.io/badge/%E2%97%8F%20live-vendor--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://vendor-cart-join.mahmoud-khairy.com)

*Frontend #4 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/CartJoin-Backend) platform.*

</div>

---

## What this is

The vendor's workspace inside the marketplace. A vendor can be approved onto multiple tenants — after sign-in they pick the tenant workspace they're operating in, and every screen below is scoped to that vendor + tenant pair (dual-scoped server-side, never client-side).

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

## Run locally and try the demo

Start a [locally seeded CartJoin API](https://github.com/mahmoudkhairy159/CartJoin-Backend#running-locally) first. Use Node.js 24.15+ (24.x) and Bun 1.3+ with the checked-in lockfile.

In `src/environments/environment.development.ts`, set `apiBaseUrl` to `http://localhost:8000/api/vendor/v1`.

```bash
bun install --frozen-lockfile
bun run start
```

Open `http://localhost:4200/auth/login` and sign in.

| Email | Password |
| --- | --- |
| `demo.vendor@cartjoin.test` | `Cartjoin@12345` |

Select Northstar Marketplace in the workspace picker, then open Products or Orders.

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/CartJoin-Backend):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Storefront](https://github.com/mahmoudkhairy159/CartJoin-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/CartJoin-Admin-Dashboard-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/CartJoin-Tenant-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
