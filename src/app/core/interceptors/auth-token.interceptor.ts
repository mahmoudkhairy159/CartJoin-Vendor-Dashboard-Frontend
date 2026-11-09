import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';

import { SessionCredential } from '@core/auth/auth.models';
import { apiPath, isApiRequest } from './api-request';
import { SessionStore } from '@core/auth/session.store';
import { TokenStorage } from '@core/auth/token.storage';

const UNAUTHENTICATED_AUTH_PATHS = [
  '/auth/login',
  '/forgot-password',
  '/resend-otp-code',
  '/verify-otp-code',
  '/reset-password',
  // Public accept-invite: never sends (and must never require) a bearer
  // credential, even if a stale one happens to be sitting in storage from an
  // unrelated signed-in tab — see `features/vendor-admin/pages/accept-invite/`.
  '/vendor-staff/invites/accept',
] as const;

export function isUnauthenticatedAuthPath(url: string): boolean {
  return UNAUTHENTICATED_AUTH_PATHS.some((path) => apiPath(url) === path);
}

/**
 * Stamps the bearer credential onto a request. Exported because the error
 * interceptor sits downstream of this one and therefore has to re-apply the
 * header itself when it replays a request after a renewal — without this the
 * replay would carry the credential that just expired.
 */
export function withBearerToken<T>(
  request: HttpRequest<T>,
  credential: SessionCredential | null,
): HttpRequest<T> {
  if (!credential || isUnauthenticatedAuthPath(request.url)) {
    return request;
  }

  return request.clone({
    setHeaders: { Authorization: `Bearer ${credential.token}` },
  });
}

export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  // Never leak the admin credential outside this application's own API.
  if (!isApiRequest(request) || isUnauthenticatedAuthPath(request.url)) {
    return next(request);
  }

  const session = inject(SessionStore);
  const storage = inject(TokenStorage);

  return next(withBearerToken(request, session.credential() ?? storage.read()));
};
