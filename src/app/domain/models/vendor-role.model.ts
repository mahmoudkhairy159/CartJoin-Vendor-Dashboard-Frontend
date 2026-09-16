import { PermissionKey } from '@core/authorization/permission-keys';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';

/**
 * The role shape embedded in `VendorAdminResource` (`whenLoaded('role')`).
 *
 * Login and `/auth/get-info` are expected to omit `permissions` the same way
 * the tenant-dashboard's `BaseTenantRoleResource` does, carrying only
 * `permission_type` — see `SessionPermissionsHydrator`, which fills the list
 * in for a CUSTOM role via a follow-up `GET /vendor-roles/{id}` call.
 */
export interface VendorRoleListItem {
  id: number;
  vendor_id: number;
  name: string;
  permission_type: VendorRolePermissionType;
  /** Present only on `GET /vendor-roles/{id}`; absent elsewhere. */
  permissions?: PermissionKey[];
}

/** Full `GET /vendor-roles/{id}` response. */
export type VendorRole = VendorRoleListItem;
