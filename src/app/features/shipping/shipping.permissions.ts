import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Shipping/config/vendor_acl.php` — four keys, applied as route
 * middleware (`vendorPermission:<key>`) on `Modules/Shipping/routes/vendor-api.php`.
 *
 * There is no `update`/`destroy` key: a shipment is never edited wholesale or
 * removed — it is only created (`create`), then moved forward through two
 * distinct write actions: a plain field update on tracking info
 * (`tracking`) and a timeline event that may also flip the shipment's own
 * status (`events`). Keep those two UI actions separate — they map to
 * different backend routes and different intents, never merge them into one
 * form.
 */
export const SHIPPING_PERMISSIONS = {
  show: 'vendor.shipments.show',
  create: 'vendor.shipments.create',
  tracking: 'vendor.shipments.tracking',
  events: 'vendor.shipments.events',
} as const satisfies Record<string, PermissionKey>;
