import { Injectable } from '@angular/core';

import { AnyPermissionKey, PermissionKey } from './permission-keys';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';

/**
 * `AnyPermissionKey` (not the bare `PermissionKey` union) so that the
 * additive reference-surface keys appended to `permission-keys.ts` (Tax has
 * none; Faqs/Core/Settings do) can be checked through the same guard/directive
 * plumbing without that shared file needing anything beyond its append-only
 * tail block.
 */
export type PermissionInput = AnyPermissionKey | readonly AnyPermissionKey[] | null | undefined;

@Injectable({ providedIn: 'root' })
export class PermissionService {
  /**
   * Whether `role` holds `key`.
   *
   * Three cases, in order:
   *
   * 1. **No role** — denied.
   * 2. **`permission_type === ALL`** — granted, whatever the list says. This
   *    mirrors `VendorAdmin::hasPermission()` on the backend.
   * 3. **CUSTOM** — granted only if the list contains the key.
   *
   * The fourth case is the awkward one: a CUSTOM role whose `permissions` is
   * `undefined`. That is not "holds nothing" — it is "the payload never carried
   * the list", which is exactly what login and `/auth/get-info` return, because
   * `VendorAdminResource` omits the field. Treating it as an empty list would
   * hide every nav item and every action from every non-owner, leaving the app
   * unusable; so an unknown list is treated as permissive.
   *
   * That is safe. Frontend permission checks are UX, not security: the server
   * re-checks each request through the `tenantPermission:` middleware and
   * answers 403, which the error interceptor toasts without ending the session.
   * The cost is a visible action that turns out to be denied, not an escalation.
   *
   * `SessionPermissionsHydrator` narrows this window by fetching the real list
   * when the actor is allowed to read their own role, and the proposed backend
   * patch closes it outright.
   */
  has(role: VendorRoleListItem | null | undefined, key: AnyPermissionKey): boolean {
    if (!role) {
      return false;
    }

    if (role.permission_type === VendorRolePermissionType.ALL) {
      return true;
    }

    if (role.permissions === undefined) {
      return true;
    }

    // `key` may be one of the additive `ReferenceSurfacePermissionKey`s, which
    // never appear in `role.permissions` (typed `PermissionKey[]`) — the cast
    // is a widening for the runtime string comparison, not a type escape.
    return role.permissions?.includes(key as PermissionKey) ?? false;
  }

  hasAny(role: VendorRoleListItem | null | undefined, input: PermissionInput): boolean {
    if (input === null || input === undefined) {
      return true;
    }

    const keys = Array.isArray(input) ? input : [input as AnyPermissionKey];
    return keys.some((key) => this.has(role, key));
  }

  /**
   * Whether gating decisions for `role` are based on a real permission list.
   *
   * `false` means {@link has} is running permissively because the list is
   * unknown, which the UI may surface as a hint rather than silently misleading
   * the user about what they can do.
   */
  isAuthoritative(role: VendorRoleListItem | null | undefined): boolean {
    if (!role) {
      return true;
    }
    return role.permission_type === VendorRolePermissionType.ALL || role.permissions !== undefined;
  }
}
