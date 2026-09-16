// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — the vendor ACL source-of-truth has not been
// confirmed against the backend yet (Phase 1 plan §6). Covers only what the
// Auth feature and Phase 1's other features are known to need so far.
// Regenerate via `bun run gen:types` (vendor mode) once the ACL config is
// confirmed, then delete this comment block.
// ---------------------------------------------------------------------------

/**
 * Every permission key the vendor-admin guard can hold.
 *
 * Keys are opaque strings — do NOT parse them, the shape is not uniformly
 * `resource.action` on the tenant/admin surfaces this was modelled on.
 */
export type PermissionKey =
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
  // Read-only reference data (no vendorPermission gate on these backend
  // routes — kept here only so shared reference-data lookups compile against
  // one PermissionKey union; treat as always-grantable).
  | 'currencies.show'
  | 'countries.show'
  | 'states.show'
  | 'cities.show'
  | 'uploads.generate'
  // SettlementPayout — `Modules/SettlementPayout/config/vendor_acl.php`.
  // Read-only vendor surface, no write routes exist. Settlements and payouts
  // are two separate top-level paths, each gated by its own single key. The
  // `settlements.export` key that used to appear in this config was a dead
  // config entry (removed by a backend fix) — export is gated by
  // `settlements.show` alone.
  | 'settlements.show'
  | 'payouts.show'
  // Review — `Modules/Review/config/vendor_acl.php`. Declared as real ACL
  // keys (they appear in `GET /permissions` and are assignable to a custom
  // vendor role), but **not actually enforced** by any `vendorPermission:`
  // middleware on `Modules/Review/routes/vendor-api.php` — only
  // `auth:vendor-api` gates `reviews.index`/`reviews.show`/`reviews.respond`/
  // `questions.answer`. `*appHasPermission` gating in the frontend is
  // cosmetic-only here; do not treat it as real access control.
  | 'reviews.show'
  | 'reviews.respond'
  // Reports — `Modules/Reports/config/vendor_acl.php`. Read-only snapshots plus
  // an async export; polling the export's status is ungated (actor-scoped).
  | 'reports.show'
  | 'reports.export'
  // Invoice — `Modules/Invoice/routes/vendor-api.php`. A single `GET /invoices`
  // route exists on this guard: no show/detail route, no PDF download.
  | 'invoices.show';

export const PERMISSION_KEYS: readonly PermissionKey[] = [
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
  'currencies.show',
  'countries.show',
  'states.show',
  'cities.show',
  'uploads.generate',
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
  'reports.export',
  'invoices.show',
] as const;

/** None known yet for the vendor surface; kept for parity with the tenant/admin pattern. */
export const UNCATALOGUED_PERMISSION_KEYS: readonly PermissionKey[] = [] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
