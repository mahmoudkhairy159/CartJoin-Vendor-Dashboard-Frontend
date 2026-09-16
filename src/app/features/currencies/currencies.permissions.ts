import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Currencies are **read-only** on this surface.
 *
 * `Modules/Currency/routes/vendor-api.php` exposes only `index`, `list-dropdown`
 * and `show`; there is no create, update or destroy for a vendor. Currencies are
 * platform reference data used for pricing/FX context.
 *
 * `vendor.currencies.show` is enforced by
 * `Vendor\CurrencyController::__construct` (`vendorPermission:vendor.currencies.show`)
 * and catalogued in `Modules/Currency/config/vendor_acl.php`, so it appears in
 * `GET /api/vendor/v1/permissions` and is assignable to a custom vendor role.
 */
export const CURRENCY_PERMISSIONS = {
  show: 'vendor.currencies.show',
} as const satisfies Readonly<Record<'show', PermissionKey>>;
