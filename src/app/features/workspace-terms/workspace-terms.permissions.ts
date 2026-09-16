import { ReferenceSurfacePermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Settings/config/vendor_acl.php` — one real, enforced ACL key
 * (`vendorPermission:settings.show`, gating `SettingController::tenantContext`).
 * Read-only by design: no `.manage` key exists on the vendor guard.
 */
export const WORKSPACE_TERMS_PERMISSIONS = {
  show: 'settings.show',
} as const satisfies Record<string, ReferenceSurfacePermissionKey>;
