import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Commission/config/vendor_acl.php` — a single key. The vendor-api
 * surface (`Modules/Commission/routes/vendor-api.php`) has only
 * `commissions.index`, `commissions.show` and `commission-adjustments.index` —
 * zero write routes by construction, and no dispute mechanism exists.
 */
export const COMMISSION_PERMISSIONS = {
  show: 'commission.show',
} as const satisfies Record<string, PermissionKey>;
