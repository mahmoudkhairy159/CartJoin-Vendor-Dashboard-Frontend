import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Order/config/vendor_acl.php` — two keys, applied as route
 * middleware (`vendorPermission:<key>`) rather than in a controller
 * constructor.
 *
 * There is no create, update or destroy key, because there are no such
 * routes on the vendor-api surface. An order is placed by a customer and may
 * involve other vendors; a vendor admin can only look at their own slice of
 * it (`show`) and move it forward through its lifecycle (`update_status`).
 * There is also no `cancel` or `add_note` key here — unlike the tenant
 * surface, the vendor guard has neither route.
 */
export const ORDER_PERMISSIONS = {
  show: 'orders.show',
  updateStatus: 'orders.update_status',
} as const satisfies Record<string, PermissionKey>;
