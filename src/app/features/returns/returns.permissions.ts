import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/OrderReturn/config/vendor_acl.php` — two keys, applied as route
 * middleware (`vendorPermission:<key>`).
 *
 * There is no create/update/destroy key: a return is customer-initiated
 * (`Modules/OrderReturn/routes/user-api.php`), never by a vendor admin.
 * `inspect` is an **advisory** verdict on the vendor's own lines — it never
 * moves `ReturnRequest.status`, which only the Tenant Admin can transition
 * (`Modules/OrderReturn/App/Http/Controllers/Tenant/OrderReturnController.php`).
 */
export const RETURN_PERMISSIONS = {
  show: 'returns.show',
  inspect: 'returns.inspect',
} as const satisfies Record<string, PermissionKey>;
