import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { tenantIdentityInterceptor } from './tenant-identity.interceptor';
import { apiUrl } from '../../../testing/api-url';

/**
 * Inverted from the tenant dashboard's `tenant-identity.interceptor.spec.ts`:
 * there, `X-Tenant-ID` is the exception on five pre-token paths; here it is
 * the rule on every vendor-api call except those same paths (plus the
 * workspace-listing endpoint itself), because the acting tenant is a runtime,
 * post-login choice rather than a build-time constant. See
 * `no-tenant-scope.spec.ts`'s vendor-dashboard equivalent for the
 * source-wide assertion that the header is named in exactly this file.
 */
describe('tenantIdentityInterceptor', () => {
  let http: HttpTestingController;
  let workspaces: WorkspaceStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tenantIdentityInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    workspaces = TestBed.inject(WorkspaceStore);
  });

  afterEach(() => {
    http.verify();
  });

  function get(path: string) {
    TestBed.inject(HttpClient).get(apiUrl(path)).subscribe();
    return http.expectOne(apiUrl(path));
  }

  const exemptPaths = [
    '/auth/login',
    '/auth/get-info',
    '/auth/logout',
    '/auth/update-info',
    '/auth/refresh-token',
    '/forgot-password',
    '/resend-otp-code',
    '/verify-otp-code',
    '/reset-password',
    '/me/change-password',
    '/me/update-fcm-token',
    '/me/account',
    '/tenant-workspaces',
  ];

  it('names the workspace on every scoped request once one is active', () => {
    workspaces.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    for (const path of ['/dashboard/widgets/overview', '/products', '/orders/1']) {
      const request = get(path);
      expect(request.request.headers.get('X-Tenant-ID'), path).toBe('7');
      request.flush({});
    }
  });

  it('sends nothing on the auth-exempt paths, whether or not a workspace is active', () => {
    workspaces.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    for (const path of exemptPaths) {
      const request = get(path);
      expect(request.request.headers.has('X-Tenant-ID'), path).toBe(false);
      request.flush({});
    }
  });

  it('sends nothing when no workspace is active yet, and warns defensively', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const request = get('/products');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
    request.flush({});

    warnSpy.mockRestore();
  });

  it('keeps workspace scope when a scoped request contains an exempt URL in its query', () => {
    workspaces.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);
    const request = get('/products?search=/auth/login');
    expect(request.request.headers.get('X-Tenant-ID')).toBe('7');
    request.flush({});
  });

  it('leaves a third-party URL untouched', () => {
    workspaces.setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);

    TestBed.inject(HttpClient).get('https://evil.example.com/products').subscribe();
    const request = http.expectOne('https://evil.example.com/products');

    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });
});
