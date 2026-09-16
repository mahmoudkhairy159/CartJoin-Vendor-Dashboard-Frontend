import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { authTokenInterceptor } from './auth-token.interceptor';
import { errorInterceptor } from './error.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { localeInterceptor } from './locale.interceptor';
import { tenantIdentityInterceptor } from './tenant-identity.interceptor';
import { apiUrl } from '../../../testing/api-url';

/**
 * Renamed from the tenant dashboard's "no tenant header" contract, inverted:
 * there `X-Tenant-ID` is redundant once a token exists because the acting
 * tenant is a JWT claim. Here it is required on every scoped request once a
 * token exists, because the acting tenant is a runtime, post-login choice a
 * vendor admin makes among their approved workspaces (`WorkspaceStore`) — see
 * `tenant-identity.interceptor.ts`. This spec exercises the full authenticated
 * chain (bearer token + locale + tenant scope) together, the way real
 * requests actually flow.
 */
describe('vendor tenant header contract', () => {
  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            authTokenInterceptor,
            tenantIdentityInterceptor,
            localeInterceptor,
            loadingInterceptor,
            errorInterceptor,
          ]),
        ),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { language: () => 'en' } },
        { provide: AuthService, useValue: { refreshToken: vi.fn() } },
      ],
    });
    TestBed.inject(SessionStore).setCredential({
      token: 'token',
      expiresAt: Date.now() + 1000,
      refreshableUntil: Date.now() + 1000,
    });
    TestBed.inject(WorkspaceStore).setWorkspaces([{ tenantId: 7, name: 'Acme Marketplace' }]);
  }

  it('sends the bearer token, language and active workspace together', () => {
    configure();

    TestBed.inject(HttpClient).get(apiUrl('/dashboard/widgets/overview')).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(
      apiUrl('/dashboard/widgets/overview'),
    );

    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    expect(request.request.headers.get('Accept-Language')).toBe('en');
    expect(request.request.headers.get('X-Tenant-ID')).toBe('7');
    request.flush({});
  });

  it('still sends no tenant scope on the auth-exempt paths even with a token in place', () => {
    configure();

    TestBed.inject(HttpClient).get(apiUrl('/forgot-password')).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne(apiUrl('/forgot-password'));

    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({});
  });
});
