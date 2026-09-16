import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { WorkspaceStore } from '@core/auth/workspace.store';

/**
 * Gates the authenticated shell on a tenant workspace being selected.
 *
 * Mirrors `auth.guard.ts`'s structure but for the workspace dimension: an
 * authenticated vendor admin with no `activeTenantId` yet (multiple approved
 * workspaces and none chosen, or zero approved workspaces) cannot make any
 * scoped vendor-api call — `tenant-identity.interceptor.ts` would send every
 * request with no `X-Tenant-ID`, which the backend 404s. Route them to the
 * picker or the empty state instead of into a shell that cannot load.
 *
 * Intended wiring: add to the `canMatch` array of the route that renders
 * `DashboardLayoutComponent`, after `authGuard` — see this feature's handoff
 * notes for the exact array order.
 */
export const workspaceGuard: CanMatchFn = () => {
  const workspaces = inject(WorkspaceStore);
  const router = inject(Router);

  if (workspaces.activeTenantId() !== null) {
    return true;
  }

  return router.createUrlTree([
    workspaces.availableWorkspaces().length === 0
      ? '/auth/no-workspace'
      : '/auth/select-workspace',
  ]);
};
