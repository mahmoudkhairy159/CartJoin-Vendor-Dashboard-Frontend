import { Injectable } from '@angular/core';

import { AnyPermissionKey, VendorPermissionKey } from './permission-keys';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';

/**
 * `AnyPermissionKey` (not the bare `PermissionKey` union) so that the
 * additive reference-surface keys appended to `permission-keys.ts` (Tax has
 * none; Faqs/Core/Settings do) can be checked through the same guard/directive
 * plumbing without that shared file needing anything beyond its append-only
 * tail block.
 */
export type PermissionInput =
  | VendorPermissionKey
  | readonly VendorPermissionKey[]
  | null
  | undefined;

@Injectable({ providedIn: 'root' })
export class PermissionService {
  /** Mirror the backend's ALL and CUSTOM role grants. */
  has(role: VendorRoleListItem | null | undefined, key: VendorPermissionKey): boolean {
    if (!role) {
      return false;
    }

    if (role.permission_type === VendorRolePermissionType.ALL) {
      return true;
    }

    return role.permission_type === VendorRolePermissionType.CUSTOM &&
      (role.permissions?.includes(key) ?? false);
  }

  hasAny(role: VendorRoleListItem | null | undefined, input: PermissionInput): boolean {
    if (input === null || input === undefined) {
      return true;
    }

    const keys = Array.isArray(input) ? input : [input as AnyPermissionKey];
    return keys.some((key) => this.has(role, key));
  }

}
