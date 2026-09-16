import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/ShippingProvider/config/vendor_acl.php` — two keys, applied as
 * route middleware on `Modules/ShippingProvider/routes/vendor-api.php`.
 *
 * This feature has no standalone route or nav entry — it is only reachable
 * as an embedded section on `features/shipping`'s shipment-detail page,
 * because every label belongs to exactly one shipment.
 */
export const SHIPPING_LABEL_PERMISSIONS = {
  show: 'vendor.shipping-labels.show',
  create: 'vendor.shipping-labels.create',
} as const satisfies Record<string, PermissionKey>;
