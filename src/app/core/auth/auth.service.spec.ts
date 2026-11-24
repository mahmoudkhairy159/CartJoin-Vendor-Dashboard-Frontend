import { workspacePage } from '../../../testing/workspace-page.stub';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';

import { TokenResponse } from './auth.models';
import { AuthService } from './auth.service';
import { AuthApiService } from '@features/auth/services/auth-api.service';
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
    workspacesApi = { list: vi.fn().mockReturnValue(of(workspacePage([]))) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthApiService, useValue: api },
        { provide: RefreshScheduler, useValue: scheduler },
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

  it('auto-selects the workspace when exactly one is approved', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    api.getInfo.mockReturnValue(of(vendorAdminWithPermissions(['dashboard.show'])));
    workspacesApi.list.mockReturnValue(of(workspacePage([{ tenantId: 7, name: 'Acme Marketplace' }])));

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
      of(workspacePage([
        { tenantId: 7, name: 'Acme Marketplace' },
        { tenantId: 8, name: 'Bravo Marketplace' },
      ])),
    );

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(workspaces.activeTenantId()).toBeNull();
    expect(workspaces.availableWorkspaces().length).toBe(2);
  });

  it('uses the role from login before discovering the approved workspaces', () => {
    api.login.mockReturnValue(
      of({
        vendor_admin: vendorAdminWithPermissions(['dashboard.show']),
        token: 'token',
        expires_in_minutes: 60,
      }),
    );
    workspacesApi.list.mockImplementation(() => {
      expect(session.vendorAdmin()?.role?.permissions).toEqual(['dashboard.show']);
      return of(workspacePage([]));
    });

    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    expect(workspacesApi.list).toHaveBeenCalled();
    expect(api.getInfo).not.toHaveBeenCalled();
  });

  it('keeps the session when the workspace list request fails', () => {
    api.login.mockReturnValue(
      of({ vendor_admin: vendorAdminWithoutRole(), token: 'token', expires_in_minutes: 60 }),
    );
    workspacesApi.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'boom' })));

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
  it('shares scheduled and reactive rotation, then permits the next rotation', () => {
    const initial = {
      token: 'old',
      sessionId: 'one-login',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 600000,
    };
    session.setCredential(initial);
    storage.write(initial);
    const reply = new Subject<TokenResponse | undefined>();
    api.refreshToken.mockReturnValue(reply);
    const a: string[] = [];
    const b: string[] = [];
    service.refreshToken().subscribe((c) => a.push(c.token));
    service.refreshToken().subscribe((c) => b.push(c.token));
    expect(api.refreshToken).toHaveBeenCalledTimes(1);
    reply.next({ token: 'new', expires_in_minutes: 60, refresh_expires_in_minutes: 1440 });
    reply.complete();
    expect(a).toEqual(['new']);
    expect(b).toEqual(['new']);
    expect(storage.read()?.sessionId).toBe('one-login');
    api.refreshToken.mockReturnValue(of({ token: 'next', expires_in_minutes: 60 }));
    service.refreshToken().subscribe();
    expect(api.refreshToken).toHaveBeenCalledTimes(2);
  });

  it('adopts another tab rotation of the same sign-in without another request', () => {
    session.setCredential({
      token: 'old',
      sessionId: 'one-login',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write({
      token: 'new',
      sessionId: 'one-login',
      expiresAt: 9999999999999,
      refreshableUntil: 9999999999999,
    });
    service.refreshToken().subscribe((c) => expect(c.token).toBe('new'));
    expect(api.refreshToken).not.toHaveBeenCalled();
  });

  it('never replays into or clears a different login from another tab', () => {
    session.setCredential({
      token: 'old',
      sessionId: 'first',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write({
      token: 'other',
      sessionId: 'second',
      expiresAt: 9999999999999,
      refreshableUntil: 9999999999999,
    });
    let rejected = false;
    service.refreshToken().subscribe({
      error: () => {
        rejected = true;
        service.clearSession();
      },
    });
    expect(rejected).toBe(true);
    expect(api.refreshToken).not.toHaveBeenCalled();
    expect(storage.read()?.token).toBe('other');
    expect(session.credential()).toBeNull();
  });
  it('checks shared storage after acquiring the cross-tab rotation lock', async () => {
    session.setCredential({
      token: 'old',
      sessionId: 'same-login',
      expiresAt: 1,
      refreshableUntil: 9999999999999,
    });
    storage.write(session.credential()!);
    let enterLock!: () => void;
    const requestLock = vi.fn(
      (_name: string, work: () => Promise<unknown>) =>
        new Promise((resolve) => {
          enterLock = () => {
            void work().then(resolve);
          };
        }),
    );
    vi.stubGlobal('navigator', { locks: { request: requestLock } });
    try {
      const result = new Promise<string>((resolve, reject) => {
        service.refreshToken().subscribe({ next: (c) => resolve(c.token), error: reject });
      });
      storage.write({
        token: 'other-tab-renewed',
        sessionId: 'same-login',
        expiresAt: 9999999999999,
        refreshableUntil: 9999999999999,
      });
      enterLock();
      expect(await result).toBe('other-tab-renewed');
      expect(requestLock).toHaveBeenCalledOnce();
      expect(api.refreshToken).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
