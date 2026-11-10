import { VendorPermissionKey } from '@core/authorization/permission-keys';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';

/** Vendor role as returned by staff lists, session endpoints, and role details. */
export interface VendorRoleListItem {
  id: number;
  vendor_id: number;
  name: string;
  permission_type: VendorRolePermissionType;
  /** Included on the signed-in actor and on role details. */
  permissions?: VendorPermissionKey[] | null;
}

/** Full `GET /vendor-roles/{id}` response. */
export type VendorRole = VendorRoleListItem;
