import { TestBed } from '@angular/core/testing';

import { PermissionKey } from './permission-keys';
import { PermissionService } from './permission.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';

describe('PermissionService', () => {
  let service: PermissionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PermissionService);
  });

  it('grants every key for permission type all', () => {
    expect(service.has(role(VendorRolePermissionType.ALL, undefined), 'orders.show')).toBe(true);
  });

  it('respects the explicit list for custom roles', () => {
    const custom = role(VendorRolePermissionType.CUSTOM, ['dashboard.show']);

    expect(service.has(custom, 'dashboard.show')).toBe(true);
    expect(service.has(custom, 'orders.show')).toBe(false);
  });

  it('grants nothing for a missing role and treats multi-segment keys as opaque', () => {
    expect(service.has(null, 'dashboard.show')).toBe(false);
    expect(
      service.has(
        role(VendorRolePermissionType.CUSTOM, ['vendor.products.submit']),
        'vendor.products.show',
      ),
    ).toBe(false);
  });

  describe('when the permission list never arrived', () => {
    // `VendorAdminResource` is expected to omit `permissions`, so this is the
    // shape a CUSTOM role actually has right after sign-in. Denying would
    // blank the whole shell; the server still enforces every request.
    const unknown: VendorRoleListItem = {
      id: 1,
      vendor_id: 1,
      name: 'Operator',
      permission_type: VendorRolePermissionType.CUSTOM,
    };

    it('is permissive rather than hiding the entire application', () => {
      expect(service.has(unknown, 'dashboard.show')).toBe(true);
      expect(service.has(unknown, 'orders.show')).toBe(true);
    });

    it('reports that gating is not authoritative', () => {
      expect(service.isAuthoritative(unknown)).toBe(false);
      expect(service.isAuthoritative(role(VendorRolePermissionType.CUSTOM, []))).toBe(true);
      expect(service.isAuthoritative(role(VendorRolePermissionType.ALL, undefined))).toBe(true);
      expect(service.isAuthoritative(null)).toBe(true);
    });

    it('still denies when the list arrived and is empty', () => {
      expect(service.has(role(VendorRolePermissionType.CUSTOM, []), 'dashboard.show')).toBe(false);
    });
  });

  describe('hasAny', () => {
    const custom = role(VendorRolePermissionType.CUSTOM, ['dashboard.show']);

    it('treats an absent requirement as no requirement', () => {
      expect(service.hasAny(custom, null)).toBe(true);
      expect(service.hasAny(custom, undefined)).toBe(true);
    });

    it('needs only one key of a list', () => {
      expect(service.hasAny(custom, ['orders.show', 'dashboard.show'])).toBe(true);
      expect(service.hasAny(custom, ['orders.show', 'vendor.products.show'])).toBe(false);
    });
  });
});

function role(
  permissionType: VendorRolePermissionType,
  permissions: PermissionKey[] | undefined,
): VendorRoleListItem {
  return {
    id: 1,
    vendor_id: 1,
    name: 'Role',
    permission_type: permissionType,
    permissions,
  };
}
