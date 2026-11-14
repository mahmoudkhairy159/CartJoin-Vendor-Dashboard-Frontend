# Screen parity matrix — vendor dashboard vs backend vendor-api

One row per routed surface. Regenerate after any backend/vendor surface change —
`bun run gen:types:check` guards the enum/ACL half of this table mechanically.

Legend — **Gate**: route-level `permissionGuard` key(s) (`✳` = deliberately ungated,
see `app.routes.ts` comments + `nav.config.spec.ts` `UNGATED_ROUTES`). **Specs**: `*.spec.ts`
files in the feature (count at time of writing, refreshed 2026-11-15). **Status**:
`done` = fully implemented vs backend; `partial` = known gap listed in Notes.

| Surface | Route(s) | Gate | Backend module (`routes/vendor-api.php`) | Specs | Status | Notes |
|---|---|---|---|---|---|---|
| Login | `/auth/login` | guestGuard | Auth | 8 | done | Rate-limit + 429 cooldown handled |
| Forgot / verify / reset | `/auth/forgot-password`, `/verify-code`, `/reset-password` | guestGuard + recoveryStepGuard | Auth | (shared) | done | Step guard blocks back-nav |
| Workspace select / none | `/auth/select-workspace`, `/auth/no-workspace` | authGuard | VendorAdmin (`tenant-workspaces`) | (header spec) | done | Auto-select when exactly one |
| Accept invite | `/auth/accept-invite?token=` | guestGuard | VendorAdmin (`vendor-staff/invites/accept`) | 1 | done | Public, token from query |
| Logout | `/auth/logout` | — | Auth | — | done | |
| Dashboard | `/dashboard` | `dashboard.show` | Dashboard | 2 | done | Per-tile `available:false` degradation |
| Products | `/products` CRUD | `vendor.products.*` | Product | 4 | done | Translatable inputs, multipart, pricing tab |
| Orders | `/orders`, `/orders/:id` | `orders.show` | Order | 4 | done | Status transitions + shipment dialog; overview embeds items + compact timeline |
| Inventory | `/inventory`, `/inventory/adjust` | `inventory.balances.show`, `inventory.adjustments.create` | Inventory | 3 | done | Balance grid resolves location names server-side |
| Returns | `/returns`, `/returns/:id` | `returns.show` | OrderReturn | 1 | done | |
| Refunds | `/refunds`, `/refunds/:id` | `refunds.show` | Refund | 1 | done | List still on pre-`app-list-page` scaffold (migration backlog) |
| Shipments | `/shipping`, `/shipping/:id` | `vendor.shipments.show` | Shipping | 2 | done | Labels embedded in shipment detail (no route) |
| Staff | `/vendor-staff`, invites | `vendor-staff.*` | VendorAdmin | 4 | done | Invite accept works logged-out |
| Roles | `/vendor-roles` CRUD | `vendor-roles.*` | VendorAdmin | (shared 4) | done | Permission matrix; catalogue degrades to raw keys |
| Commissions | `/commissions`, `/adjustments`, `/:id` | `commission.show` | Commission | 1 | done | Adjustments list consumes `meta.pagination` shape |
| Settlements | `/settlements`, `/:id` | `settlements.show` | SettlementPayout | 3 | done | Async 202 + poll export dialog |
| Payouts | `/payouts`, `/:id` | `payouts.show` | SettlementPayout | (shared 3) | done | Payout embeds its settlement |
| Invoices | `/invoices`, `/:id` | `invoices.show` | Invoice | 2 | done | |
| Reviews | `/reviews`, `/:id` | `reviews.show` | Review | 4 | done | |
| Questions | `/questions`, `/:id` | `reviews.show` | Review | (shared 4) | done | |
| Taxes | `/taxes`, `/:id` | ✳ ungated | Tax (no `vendor_acl.php`) | 1 | done | Read-only reference data |
| FAQs | `/faqs` | `faqs.show` | Faqs | 1 | done | |
| Brands | `/brands`, `/:id` | `brands.show` (route gate added 2026-11-15) | Brand | 2 | done | Was untested; specs added 2026-11-15 |
| Categories | `/categories`, `/:id` | ✳ ungated | Category (no `vendor_acl.php`) | 2 | done | Read-only; `categories.show` is typing-only. Specs added 2026-11-15 |
| Store configuration | `/store-configuration` | `vendor.{colors,tags,configs}.show` (array) | Core | 1 | done | Independent per-section load/error |
| Workspace terms | `/workspace-terms` | `WORKSPACE_TERMS_PERMISSIONS.show` | Settings | 1 | done | Specs added 2026-11-15 |
| Reports | `/reports/:type` (10 types) | `reports.show` | Reports | 1 | done | ApexCharts; generator tables |
| Notifications | `/notifications/inbox`, `/preferences` | ✳ ungated | Notification (no `vendor_acl.php`) | 2 | done | Own inbox/prefs per signed-in staff |
| Vendor profile | `/vendor-profile` (4 tabs) | `my-vendor.show` + per-tab | Vendor | 5 | done | Geo cascade + maps picker, documents, payout accounts |
| Account settings | `/profile` | ✳ ungated | Auth (`/me/*`) | 1 | done | |
| Forbidden / Not found | `/forbidden`, `**` | — | — | 0 | done | Shell + root 404 variants |

## Cross-cutting guarantees

| Concern | Mechanism | Gate |
|---|---|---|
| Enum drift | `scripts/generate-backend-types.mjs` regenerates existing `domain/enums/*` in place from `Modules/*/App/Enums` | `bun run gen:types:check` |
| Permission-key drift | same script checks `Modules/*/config/vendor_acl.php` keys against `permission-keys.ts`; missing-in-FE is a hard error, FE-only warns (allowlist in script) | `bun run gen:types:check` |
| i18n en/ar leaf parity | catalogue parity spec + `bun run i18n:merge` refuses unbalanced fragments | unit suite |
| Pagination envelope | `ApiClient.normalizeData()` canonicalises the three backend shapes into `Paginated<T>` | unit suite |
| Money as string | `MoneyPipe` / `money-input` / string `stat-card` values; never parsed to float | unit suite |
| 404 vs 403 | 404 → `not-found-state`; 403 → toast, never logout | unit suite + browser QA |
| Tenant scoping | `X-Tenant-ID` from `WorkspaceStore`, 8-path pre-workspace allowlist | `tenant-identity.interceptor` specs |

## Known gaps / backlog (post-overhaul)

1. ~~Unit-spec gaps~~ — closed 2026-11-15 (brands, categories, workspace-terms specs added; suite 154 files / 928 tests).
2. **`app-list-page` migration unfinished**: refunds, returns (and ~10 more lists) still
   import `EmptyState`/`ErrorState`/`LoadingBlock` directly and repeat `ListPageController`
   accessor boilerplate instead of the shared scaffold.
3. **God components** (see `CODING-STANDARDS.md`): `filter-bar` (~1,130 lines),
   `import-dialog` (~925), `dashboard` (~636), `sidebar` (~609), `header` (~560).
4. **Global CSS 377 kB raw** (Tagus kit monoliths) — prune against real usage coverage.
5. **Permission-negative browser QA** needs a limited CUSTOM-role account (seed one via
   `/vendor-roles` + `/vendor-staff`).
6. **Dual state components** (`inline-state` vs `empty-state`/`error-state`) and dual
   paginator paths — consolidate or document the split in CODING-STANDARDS.
