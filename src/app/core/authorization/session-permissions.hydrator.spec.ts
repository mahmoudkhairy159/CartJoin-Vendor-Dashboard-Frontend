import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionPermissionsHydrator } from './session-permissions.hydrator';
import { SessionStore } from '@core/auth/session.store';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { apiUrl } from '../../../testing/api-url';
import {
  vendorAdminWithPermissions,
  vendorAdminWithUnknownPermissions,
} from '../../../testing/session.stub';

describe('SessionPermissionsHydrator', () => {
  let hydrator: SessionPermissionsHydrator;
  let session: SessionStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    hydrator = TestBed.inject(SessionPermissionsHydrator);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fills in the permission list the session payload omitted', () => {
    session.setVendorAdmin(vendorAdminWithUnknownPermissions());

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectOne(apiUrl('/vendor-roles/99')).flush({
      success: true,
      statusCode: 200,
      data: {
        id: 99,
        vendor_id: 1,
        name: 'Operator',
        permission_type: VendorRolePermissionType.CUSTOM,
        permissions: ['orders.show', 'orders.update_status'],
      },
    });

    expect(authoritative).toBe(true);
    expect(session.vendorAdmin()?.role?.permissions).toEqual([
      'orders.show',
      'orders.update_status',
    ]);
  });

  /**
   * The lookup is itself gated on the vendor equivalent of `roles.show`, which
   * a restricted role may not hold. A 403 is therefore an ordinary outcome,
   * not a fault: it must not toast, must not end the session, and must leave
   * gating permissive.
   */
  it('treats a denied role lookup as an expected outcome', () => {
    session.setVendorAdmin(vendorAdminWithUnknownPermissions());

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    const request = http.expectOne(apiUrl('/vendor-roles/99'));
    request.flush(
      { success: false, statusCode: 403, message: 'denied' },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(authoritative).toBe(false);
    expect(session.vendorAdmin()?.role?.permissions).toBeUndefined();
  });

  it('asks for nothing when the role already grants everything', () => {
    const owner = vendorAdminWithPermissions([]);
    session.setVendorAdmin({
      ...owner,
      role: { ...owner.role!, permission_type: VendorRolePermissionType.ALL, permissions: undefined },
    });

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(true);
  });

  it('asks for nothing when the list already arrived', () => {
    session.setVendorAdmin(vendorAdminWithPermissions(['orders.show']));

    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(true);
  });

  it('asks for nothing when there is no session', () => {
    let authoritative: boolean | undefined;
    hydrator.hydrate().subscribe((value) => (authoritative = value));

    http.expectNone(() => true);
    expect(authoritative).toBe(false);
  });
});
