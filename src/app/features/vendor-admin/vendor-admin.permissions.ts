import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/VendorAdmin/config/vendor_acl.php` — the staff resource
 * (`/vendor-staff`), verified against `VendorAdminController`'s
 * `vendorPermission:` middleware:
 *
 * ```php
 * vendorPermission:vendor-staff.show     -> index, show
 * vendorPermission:vendor-staff.create   -> store
 * vendorPermission:vendor-staff.update   -> update, toggleIsActive
 * vendorPermission:vendor-staff.destroy  -> destroy
 * vendorPermission:vendor-staff.export   -> export
 * vendorPermission:vendor-staff.import   -> import, import/validate
 * ```
 *
 * The `invites` sub-resource (`/vendor-staff/invites/*`) reuses these same
 * five keys — `VendorAdminInviteController`'s middleware maps `index`/`show`
 * to `vendor-staff.show`, `store`/`resend` to `vendor-staff.create`, and
 * `destroy` (revoke) to `vendor-staff.destroy`. `accept` is public and carries
 * no permission gate at all. No separate `vendor-staff-invites.*` keys exist.
 */
export const VENDOR_STAFF_PERMISSIONS = {
  show: 'vendor-staff.show',
  create: 'vendor-staff.create',
  update: 'vendor-staff.update',
  destroy: 'vendor-staff.destroy',
  export: 'vendor-staff.export',
  import: 'vendor-staff.import',
} as const satisfies Record<string, PermissionKey>;

/**
 * `Modules/VendorAdmin/config/vendor_acl.php` — the roles resource
 * (`/vendor-roles`), verified against `VendorRoleController`'s
 * `vendorPermission:` middleware:
 *
 * ```php
 * vendorPermission:vendor-roles.show     -> index, show, listDropdown
 * vendorPermission:vendor-roles.create   -> store
 * vendorPermission:vendor-roles.update   -> update
 * vendorPermission:vendor-roles.destroy  -> destroy
 * ```
 */
export const VENDOR_ROLE_PERMISSIONS = {
  show: 'vendor-roles.show',
  create: 'vendor-roles.create',
  update: 'vendor-roles.update',
  destroy: 'vendor-roles.destroy',
} as const satisfies Record<string, PermissionKey>;
