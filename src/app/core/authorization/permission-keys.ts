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
  // Read-only reference data (no vendorPermission gate on these backend
  // routes — kept here only so shared reference-data lookups compile against
  // one PermissionKey union; treat as always-grantable).
  | 'currencies.show'
  | 'countries.show'
  | 'states.show'
  | 'cities.show'
  | 'uploads.generate';

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'dashboard.show',
  'orders.show',
  'orders.update_status',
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
] as const;

/** None known yet for the vendor surface; kept for parity with the tenant/admin pattern. */
export const UNCATALOGUED_PERMISSION_KEYS: readonly PermissionKey[] = [] as const;

export function isPermissionKey(value: unknown): value is PermissionKey {
  return (PERMISSION_KEYS as readonly unknown[]).includes(value);
}
