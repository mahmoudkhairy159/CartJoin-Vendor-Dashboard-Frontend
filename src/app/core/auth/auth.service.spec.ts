import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from './auth.service';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { SessionPermissionsHydrator } from '@core/authorization/session-permissions.hydrator';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';
import { WorkspaceStore } from './workspace.store';
import { WorkspacesApiService } from './workspaces-api.service';
import { vendorAdminWithPermissions, vendorAdminWithoutRole } from '../../../testing/session.stub';

describe('AuthService', () => {
  let service: AuthService;
  let session: SessionStore;
  let storage: TokenStorage;
  let workspaces: WorkspaceStore;
  let scheduler: { schedule: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  let hydrator: { hydrate: ReturnType<typeof vi.fn> };
  let workspacesApi: { list: ReturnType<typeof vi.fn> };
  let api: {
    login: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    refreshToken: ReturnType<typeof vi.fn>;
    getInfo: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    api = { login: vi.fn(), logout: vi.fn(), refreshToken: vi.fn(), getInfo: vi.fn() };
    scheduler = { schedule: vi.fn(), cancel: vi.fn() };
    hydrator = { hydrate: vi.fn().mockReturnValue(of(true)) };
    workspacesApi = { list: vi.fn().mockReturnValue(of([])) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthApiService, useValue: api },
        { provide: RefreshScheduler, useValue: scheduler },
        { provide: SessionPermissionsHydrator, useValue: hydrator },
        { provide: WorkspacesApiService, useValue: workspacesApi },
      ],
    });
    service = TestBed.inject(AuthService);
    session = TestBed.inject(SessionStore);
    storage = TestBed.inject(TokenStorage);
    workspaces = TestBed.inject(WorkspaceStore);
  });

  it('stores credential and identity after sign-in', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(session.credential()?.token).toBe('token');
    expect(session.vendorAdmin()?.name).toBe('Vendor Admin 1');
    expect(storage.read()?.token).toBe('token');
    expect(scheduler.schedule).toHaveBeenCalled();
  });

  it('auto-selects the workspace when exactly one is approved, after get-info resolves', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));
    workspacesApi.list.mockReturnValue(of([{ tenantId: 7, name: 'Acme Marketplace' }]));

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(workspacesApi.list).toHaveBeenCalled();
    expect(workspaces.activeTenantId()).toBe(7);
  });

  it('leaves the workspace unselected when more than one is approved', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));
    workspacesApi.list.mockReturnValue(
      of([
        { tenantId: 7, name: 'Acme Marketplace' },
        { tenantId: 8, name: 'Bravo Marketplace' },
      ]),
    );

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(workspaces.activeTenantId()).toBeNull();
    expect(workspaces.availableWorkspaces().length).toBe(2);
  });

  /**
   * The login body carries no `role`: `Vendor\AuthService::login` eager-loads
   * nothing and `VendorAdminResource` wraps the relation in `whenLoaded()`.
   * Without the follow-up call the session has no `permission_type`, so every
   * guard denies and the operator lands on an empty shell.
   */
  it('completes the identity through get-info because login omits the role', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(api.getInfo).toHaveBeenCalled();
    expect(session.vendorAdmin()?.role?.permissions).toEqual(['dashboard.show']);
    expect(hydrator.hydrate).toHaveBeenCalled();
  });

  it('keeps the session when the follow-up identity call fails', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

    let emitted = false;
    service.login({ identity: 'owner', password: 'secret' }).subscribe(() => (emitted = true));

    expect(emitted).toBe(true);
    expect(session.credential()?.token).toBe('token');
    expect(storage.read()?.token).toBe('token');
  });

  it('clears credential and identity on sign-out', () => {
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    session.setVendorAdmin(vendorAdminWithPermissions([]));
    storage.write({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.logout.mockReturnValue(of(undefined));

    service.logout().subscribe();

    expect(session.credential()).toBeNull();
    expect(session.vendorAdmin()).toBeNull();
    expect(storage.read()).toBeNull();
    expect(scheduler.cancel).toHaveBeenCalled();
    expect(workspaces.activeTenantId()).toBeNull();
  });

  it('rehydrates a stored credential via get-info', () => {
    storage.write({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));

    service.restore().subscribe((restored) => {
      expect(restored?.name).toBe('Vendor Admin 1');
    });

    expect(api.getInfo).toHaveBeenCalled();
    expect(hydrator.hydrate).toHaveBeenCalled();
    expect(session.vendorAdmin()?.name).toBe('Vendor Admin 1');
  });

  it('clears silently when session restore fails', () => {
    storage.write({
      token: 'bad',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    api.getInfo.mockReturnValue(throwError(() => ({ statusCode: 401, message: 'Expired' })));

    service.restore().subscribe((restored) => {
      expect(restored).toBeNull();
    });

    expect(session.credential()).toBeNull();
    expect(storage.read()).toBeNull();
  });
});
