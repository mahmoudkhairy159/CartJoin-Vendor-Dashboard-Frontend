import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Refund/config/vendor_acl.php` — a single key. There is no write
 * route at all on the vendor-api surface (`Modules/Refund/routes/vendor-api.php`
 * has only `index`/`show`) and no dispute mechanism.
 */
export const REFUND_PERMISSIONS = {
  show: 'refunds.show',
} as const satisfies Record<string, PermissionKey>;
