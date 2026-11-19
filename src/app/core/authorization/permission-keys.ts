// ---------------------------------------------------------------------------
// Confirmed against every module's `config/vendor_acl.php`, aggregated and
// served via `GET /api/vendor/v1/permissions`. Regenerate via
// `bun run gen:types` (vendor mode) if that tooling becomes available; until
// then, keep this file in sync by re-reading the backend ACL configs.
// ---------------------------------------------------------------------------

/**
 * Every permission key the vendor-admin guard can hold.
 *
 * Keys are opaque strings — do NOT parse them, the shape is not uniformly
 * `resource.action` on the tenant/admin surfaces this was modelled on.
 */
export type PermissionKey =
  // MarketplaceOps/config/vendor_acl.php: workspace service policies and cases.
  // Storefront — Modules/Storefront/config/vendor_acl.php; workspace publication consent.
  | 'vendor.discovery.manage'
  | 'vendor.marketplace-operations.show'
  | 'vendor.marketplace-policies.accept'
  | 'vendor.marketplace-cases.respond'
  // FlashSale/config/vendor_acl.php: view campaigns and manage vendor-funded proposals.
  | 'flash-sales.show'
  | 'price-list-agreements.show'
  | 'price-list-agreements.decide'
  | 'flash-sales.propose'
  // Dashboard
  | 'dashboard.show'
  // My Store (org profile — also gates addresses: `VendorAddressController`
  // has no permission keys of its own, it reuses `my-vendor.show`/`.update`;
  // confirmed against `Modules/Vendor/App/Http/Controllers/Vendor/*`)
  | 'my-vendor.show'
  | 'my-vendor.update'
  | 'vendor-documents.show'
  | 'vendor-documents.create'
  | 'vendor-payout-accounts.show'
  | 'vendor-payout-accounts.create'
  | 'vendor-payout-accounts.update'
  | 'vendor-payout-accounts.destroy'
  // Products — corrected against `Modules/Product/config/vendor_acl.php` and
  // `ProductController`'s `vendorPermission:` middleware (three-segment keys,
  // NOT `products.*` — every other Phase 1 vendor key here is two-segment,
  // but this module's ACL config is namespaced `vendor.products.*`).
  | 'vendor.products.show'
  | 'vendor.products.create'
  | 'vendor.products.update'
  | 'vendor.products.submit'
  | 'vendor.products.destroy'
  // Orders
  | 'orders.show'
  | 'orders.update_status'
  // OrderReturn — `Modules/OrderReturn/config/vendor_acl.php`. `inspect` is
  // advisory-only (never moves the return's own status).
  | 'returns.show'
  | 'returns.inspect'
  // Refund — `Modules/Refund/config/vendor_acl.php`. Read-only, no write keys
  // exist on the vendor guard at all.
  | 'refunds.show'
  // Commission — `Modules/Commission/config/vendor_acl.php`. Read-only, no
  // write keys exist on the vendor guard at all (no dispute mechanism).
  | 'commission.show'
  // Shipping — `Modules/Shipping/config/vendor_acl.php`. No update/destroy:
  // a shipment is only created, then advanced via `tracking` (plain field
  // update) or `events` (new timeline row, may also flip `status`).
  | 'vendor.shipments.show'
  | 'vendor.shipments.create'
  | 'vendor.shipments.tracking'
  | 'vendor.shipments.events'
  | 'vendor.shipments.fulfillment'
  // ShippingProvider — shipment labels, `Modules/ShippingProvider/config/vendor_acl.php`.
  | 'vendor.shipping-labels.show'
  | 'vendor.shipping-labels.create'
  // Inventory — `Modules/Inventory/config/vendor_acl.php`, confirmed against
  // `InventoryBalanceController`/`InventoryAdjustmentController`'s
  // `vendorPermission:` middleware. Balances are list-only and adjustments
  // are create-only on this guard — no other keys exist for either resource.
  | 'inventory.balances.show'
  | 'inventory.adjustments.create'
  // VendorAdmin — Staff, `Modules/VendorAdmin/config/vendor_acl.php` (`/vendor-staff`).
  // Invites reuse these same five keys (no separate invite-specific keys) per
  // `StoreVendorAdminInviteRequest`'s controller middleware.
  | 'vendor-staff.show'
  | 'vendor-staff.create'
  | 'vendor-staff.update'
  | 'vendor-staff.destroy'
  | 'vendor-staff.export'
  | 'vendor-staff.import'
  // VendorAdmin — Roles, `Modules/VendorAdmin/config/vendor_acl.php` (`/vendor-roles`).
  | 'vendor-roles.show'
  | 'vendor-roles.create'
  | 'vendor-roles.update'
  | 'vendor-roles.destroy'
  // Currency — `Modules/Currency/config/vendor_acl.php`. Read-only
  // (index/show/list-dropdown), gated by `vendorPermission:vendor.currencies.show`.
  | 'vendor.currencies.show'
  // Area — `Modules/Area/config/vendor_acl.php`. Declared as real ACL keys
  // (assignable to a custom vendor role, appear in `GET /permissions`), but
  // **not enforced** by any `vendorPermission:` middleware on
  // `Modules/Area/routes/vendor-api.php` — only `auth:vendor-api` gates
  // index/show/getByCountryId/getByStateId. `*appHasPermission` gating in the
  // frontend is cosmetic-only here; do not treat it as real access control.
  | 'vendor.countries.show'
  | 'vendor.states.show'
  | 'vendor.cities.show'
  // Core — presigned uploads, `Modules/Core/config/vendor_acl.php`, confirmed
  // against `Vendor\PresignedUploadController`'s `vendorPermission:` middleware.
  | 'vendor.uploads.generate'
  // SettlementPayout — `Modules/SettlementPayout/config/vendor_acl.php`.
  // Read-only vendor surface, no write routes exist. Settlements and payouts
  // are two separate top-level paths, each gated by its own single key. The
  // `settlements.export` key that used to appear in this config was a dead
  // config entry (removed by a backend fix) — export is gated by
  // `settlements.show` alone.
  | 'settlements.show'
  | 'payouts.show'
  // Review and Q&A — enforced by `Modules/Review/routes/vendor-api.php`.
  | 'reviews.show'
  | 'reviews.respond'
  // Reports — `Modules/Reports/config/vendor_acl.php`. Read-only snapshots plus
  // an async export; polling the export's status is ungated (actor-scoped).
  | 'reports.show'
  | 'reports.generate'
  | 'reports.export'
  // Invoice list and detail — `Modules/Invoice/routes/vendor-api.php`.
  | 'invoices.show'
  // --- Additive block (pricing tab on the product detail page) ---
  // Pricing — `Modules/Pricing/config/vendor_acl.php`, confirmed against
  // `ProductPriceController`'s `vendorPermission:` middleware.
  | 'pricing.product-prices.show'
  | 'pricing.product-prices.create'
  | 'pricing.product-prices.update'
  | 'pricing.product-prices.destroy';

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'vendor.discovery.manage',
  'vendor.marketplace-operations.show',
  'vendor.marketplace-policies.accept',
  'vendor.marketplace-cases.respond',
  'flash-sales.show',
  'price-list-agreements.show',
  'price-list-agreements.decide',
  'flash-sales.propose',
  'dashboard.show',
  'orders.show',
  'orders.update_status',
  'returns.show',
  'returns.inspect',
  'refunds.show',
  'commission.show',
  'vendor.shipments.show',
  'vendor.shipments.create',
  'vendor.shipments.tracking',
  'vendor.shipments.events',
  'vendor.shipments.fulfillment',
  'vendor.shipping-labels.show',
  'vendor.shipping-labels.create',
  'inventory.balances.show',
  'inventory.adjustments.create',
  'vendor-staff.show',
  'vendor-staff.create',
  'vendor-staff.update',
  'vendor-staff.destroy',
  'vendor-staff.export',
  'vendor-staff.import',
  'vendor-roles.show',
  'vendor-roles.create',
  'vendor-roles.update',
  'vendor-roles.destroy',
  'vendor.currencies.show',
  'vendor.countries.show',
  'vendor.states.show',
  'vendor.cities.show',
  'vendor.uploads.generate',
  'vendor.products.create',
  'vendor.products.destroy',
  'vendor.products.show',
  'vendor.products.submit',
  'vendor.products.update',
  'my-vendor.show',
  'my-vendor.update',
  'vendor-documents.create',
  'vendor-documents.show',
  'vendor-payout-accounts.create',
  'vendor-payout-accounts.destroy',
  'vendor-payout-accounts.show',
  'vendor-payout-accounts.update',
  'settlements.show',
  'payouts.show',
  'reviews.show',
  'reviews.respond',
  'reports.show',
  'reports.generate',
  'reports.export',
  'invoices.show',
  // --- Additive block (pricing tab on the product detail page) ---
  'pricing.product-prices.show',
  'pricing.product-prices.create',
  'pricing.product-prices.update',
  'pricing.product-prices.destroy',
] as const;

/** None known yet for the vendor surface; kept for parity with the tenant/admin pattern. */
export const UNCATALOGUED_PERMISSION_KEYS: readonly PermissionKey[] = [] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}

// ---------------------------------------------------------------------------
// ADDITIVE BLOCK — appended by the frontend-developer subagent that built the
// read-only Tax/Faqs/Core-reference-data/Settings vendor-api surfaces (all
// previously uncovered by this frontend). Kept as a separate type + const,
// never merged into the `PermissionKey` union above, so this shared file
// needed no edit beyond this append (multiple agents touch this repo in
// parallel this pass). Any consumer that must accept both unions imports
// `AnyPermissionKey` below instead of widening `PermissionKey` itself.
//
// Sources, each confirmed against the module's own `config/vendor_acl.php`:
//   - `Modules/Faqs/config/vendor_acl.php` — `faqs.show`, `faq-categories.show`,
//     each enforced by its own `vendorPermission:` middleware.
//   - `Modules/Core/config/vendor_acl.php` — `vendor.colors.show`,
//     `vendor.tags.show`, `vendor.configs.show`. `vendor.uploads.generate` is
//     intentionally omitted — no frontend surface added in this pass consumes
//     the presigned-upload route.
//   - `Modules/Settings/config/vendor_acl.php` — `settings.show` (read-only by
//     design; no `.manage` key exists on the vendor guard).
//   - `Modules/Tax` ships no `config/vendor_acl.php` at all, so it contributes
//     no key here — its vendor-api routes are gated by `auth:vendor-api` only.
// ---------------------------------------------------------------------------

export type ReferenceSurfacePermissionKey =
  | 'faqs.show'
  | 'faq-categories.show'
  | 'vendor.colors.show'
  | 'vendor.tags.show'
  | 'vendor.configs.show'
  | 'settings.show';

export const REFERENCE_SURFACE_PERMISSION_KEYS: readonly ReferenceSurfacePermissionKey[] = [
  'faqs.show',
  'faq-categories.show',
  'vendor.colors.show',
  'vendor.tags.show',
  'vendor.configs.show',
  'settings.show',
];

/** Union of the original catalogue plus this pass's additive block. */
export type AnyPermissionKey = PermissionKey | ReferenceSurfacePermissionKey;

// ---------------------------------------------------------------------------
// Catalog reference block — appended for the read-only brand/category vendor
// surfaces (`/brands`, `/categories`), mirroring the ReferenceSurface block
// above. Sources verified against the backend:
//   - `Modules/Brand/config/vendor_acl.php` — `brands.show` (the module's
//     only vendor key; enforced by `vendorPermission:` on the brand routes).
//   - `Modules/Category` ships no `config/vendor_acl.php` — its vendor routes
//     are gated by `auth:vendor-api` only, same reasoning as `Modules/Tax`;
//     `categories.show` exists on the admin/tenant guards and is carried here
//     so `ENTITY_DESTINATIONS` can stay `satisfies`-checked uniformly.
// ---------------------------------------------------------------------------

export type CatalogReferencePermissionKey = 'brands.show' | 'categories.show';

export const CATALOG_REFERENCE_PERMISSION_KEYS: readonly CatalogReferencePermissionKey[] = [
  'brands.show',
  'categories.show',
];

/** Every permission key the vendor guard can express, across all blocks. */
export type VendorPermissionKey = AnyPermissionKey | CatalogReferencePermissionKey;

export function isCatalogReferencePermissionKey(
  value: unknown,
): value is CatalogReferencePermissionKey {
  return (CATALOG_REFERENCE_PERMISSION_KEYS as readonly unknown[]).includes(value);
}
