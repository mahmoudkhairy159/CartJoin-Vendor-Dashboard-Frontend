import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { apiPath } from './api-request';
import { isUnauthenticatedAuthPath } from './auth-token.interceptor';

/**
 * The five sign-in/recovery paths plus the workspace-listing call itself —
 * every request the vendor admin can legitimately make **before** an active
 * tenant workspace is known.
 *
 * This is the inverse of the tenant dashboard's interceptor of the same name.
 * There, `X-Tenant-ID` is the rare exception, stamped only on the handful of
 * pre-token auth calls, because the acting tenant is otherwise a fixed,
 * build-time `environment.tenantId` (or resolved from the subdomain). Here,
 * the acting tenant is a **per-session runtime choice** — a vendor can be
 * approved to sell on more than one tenant marketplace — so `X-Tenant-ID` is
 * the rule and this exemption list is the only exception. Every other
 * vendor-api request must carry the workspace the vendor admin picked (or was
 * auto-assigned) after login, because `ResolveVendorTenantMiddleware` 404s
 * anti-enumeration-style otherwise.
 */
const TENANT_SCOPE_EXEMPT_PATHS: readonly string[] = [
  '/auth/get-info',
  '/auth/logout',
  '/auth/refresh-token',
  '/auth/update-info',
  '/me/change-password',
  '/me/update-fcm-token',
  '/me/account',
  '/tenant-workspaces',
];

export const tenantIdentityInterceptor: HttpInterceptorFn = (request, next) => {
  const path = apiPath(request.url);
  if (path === null || TENANT_SCOPE_EXEMPT_PATHS.includes(path) || isUnauthenticatedAuthPath(request.url)) {
    return next(request);
  }

  const tenantId = inject(WorkspaceStore).activeTenantId();

  if (tenantId === null) {
    // In practice `workspace.guard.ts` should have kept the app from reaching
    // this state — the shell route it protects is where every scoped call
    // originates. Surfacing a warning rather than throwing keeps a stray call
    // (e.g. from a background refresh racing a logout) from crashing the
    // request pipeline outright; the backend still 404s it safely.
    console.warn(
      `[tenantIdentityInterceptor] No active tenant workspace selected; sending "${request.method} ${request.url}" without X-Tenant-ID.`,
    );
    return next(request);
  }

  return next(request.clone({ setHeaders: { 'X-Tenant-ID': String(tenantId) } }));
};
