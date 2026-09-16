import { TestBed } from '@angular/core/testing';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';

/**
 * A signed-in vendor admin holding exactly `permissions` — the setup every
 * permission-gating spec needs, so no feature has to re-declare the fixture.
 */
export function signInWith(permissions: readonly PermissionKey[]): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setVendorAdmin(vendorAdminWithPermissions(permissions));
  return session;
}

/** A signed-in owner whose role grants everything, for "no gate applies" cases. */
export function signInAsOwner(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setVendorAdmin({
    ...vendorAdminWithPermissions([]),
    is_owner: true,
    role: { ...roleWith([]), permission_type: VendorRolePermissionType.ALL, permissions: undefined },
  });
  return session;
}

export function vendorAdminWithPermissions(permissions: readonly PermissionKey[]): VendorAdmin {
  return {
    id: 1,
    vendor_id: 1,
    role_id: 99,
    name: 'Vendor Admin 1',
    email: 'vendor-admin@example.com',
    is_active: true,
    is_owner: false,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: roleWith(permissions),
  };
}

/**
 * A CUSTOM role carrying an explicit list.
 *
 * Note this is deliberately more informative than the real login payload:
 * `VendorAdminResource` is expected to omit `permissions`, which makes gating
 * permissive until `SessionPermissionsHydrator` fills it in. Specs assert the
 * gated behaviour, so they start from the hydrated state. Use
 * {@link vendorAdminWithUnknownPermissions} to exercise the permissive path.
 */
export function roleWith(permissions: readonly PermissionKey[]): VendorRoleListItem {
  return {
    id: 99,
    vendor_id: 1,
    name: 'Operator',
    permission_type: VendorRolePermissionType.CUSTOM,
    permissions: [...permissions],
  };
}

/** The `/auth/get-info` shape: a CUSTOM role whose permission list never arrived. */
export function vendorAdminWithUnknownPermissions(): VendorAdmin {
  const vendorAdmin = vendorAdminWithPermissions([]);
  const { permissions: _dropped, ...role } = roleWith([]);
  return { ...vendorAdmin, role };
}

/** The `POST /auth/login` shape: no role at all, because nothing was eager-loaded. */
export function vendorAdminWithoutRole(): VendorAdmin {
  const { role: _dropped, ...vendorAdmin } = vendorAdminWithPermissions([]);
  return vendorAdmin;
}
