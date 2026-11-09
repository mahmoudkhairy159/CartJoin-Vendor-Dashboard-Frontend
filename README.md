<div align="center">

# CartJoin — Vendor Portal

**Where vendors sell across tenants — products, inventory and payouts in one workspace.**

[![Angular](https://img.shields.io/badge/Angular-22-0F0F11?style=flat-square&logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Guard](https://img.shields.io/badge/API%20guard-vendor--api-1F6FEB?style=flat-square)](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB)
[● Live](https://img.shields.io/badge/%E2%97%8F%20live-vendor--cart--join.mahmoud--khairy.com-2EA043?style=flat-square)](https://vendor-cart-join.mahmoud-khairy.com)

*Frontend #4 of 4 in the [CartJoin](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) platform.*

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

## Engineering notes

- **Workspace model** — a vendor's active tenant is a per-session choice, not a deployment constant; the workspace store swaps scope without re-login
- **Dual-scoped API** — every request is validated against both `vendor_id` and `tenant_id` server-side; the client sends neither
- **Buyer-redacted invoices** — vendor invoices carry line economics only, no buyer identity; the UI reflects that contract instead of guessing
- **Commission-aware** — settlement screens show the commission rules that produced each line, not just totals

## Try it — demo account

Log in as the vendor owner at the [live portal](https://vendor-cart-join.mahmoud-khairy.com) or against a locally seeded backend.

| App | Demo email | Password |
|---|---|---|
| Vendor portal | `demo.vendor@cartjoin.test` | `Cartjoin@12345` |

The same account works on both — a fresh `migrate --seed` backend creates identical accounts (see the [core README](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB#try-it--seeded-demo-accounts) for the other guards: admin, tenant, customer).

## Running locally

```bash
npm install --legacy-peer-deps
npx ng serve
```

## The platform

One of four Angular clients on the [CartJoin core API](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB):

[Platform core (Laravel 12)](https://github.com/mahmoudkhairy159/Laravel-Multitenancy-Ecommerce-Single-DB) · [Storefront](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Storefront-Frontend) · [Admin dashboard](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Admin-Dashboard-Frontend) · [Tenant back office](https://github.com/mahmoudkhairy159/Angular-Multitenancy-Ecommerce-Tenant-Dashboard-Frontend)

---

<div align="center">

Built and maintained by [Mahmoud Khairy](https://github.com/mahmoudkhairy159)

</div>
