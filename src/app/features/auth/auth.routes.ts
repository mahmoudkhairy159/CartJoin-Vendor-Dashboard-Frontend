import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { guestGuard } from '@core/guards/guest.guard';
import { recoveryStepGuard } from '@core/guards/recovery-step.guard';
import { AuthLayoutComponent } from '@layout/auth-layout/auth-layout.component';

export const authRoutes: Routes = [
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'login',
      },
      {
        path: 'login',
        canMatch: [guestGuard],
        loadComponent: () =>
          import('./pages/login/login.component').then((module) => module.LoginComponent),
        data: { title: 'auth.login.title' },
      },
      {
        path: 'forgot-password',
        canMatch: [guestGuard],
        loadComponent: () =>
          import('./pages/forgot-password/forgot-password.component').then(
            (module) => module.ForgotPasswordComponent,
          ),
        data: { title: 'auth.recovery.request.title' },
      },
      {
        path: 'verify-code',
        canMatch: [guestGuard, recoveryStepGuard('verify')],
        loadComponent: () =>
          import('./pages/verify-code/verify-code.component').then(
            (module) => module.VerifyCodeComponent,
          ),
        data: { title: 'auth.recovery.verify.title' },
      },
      {
        path: 'reset-password',
        canMatch: [guestGuard, recoveryStepGuard('reset')],
        loadComponent: () =>
          import('./pages/reset-password/reset-password.component').then(
            (module) => module.ResetPasswordComponent,
          ),
        data: { title: 'auth.recovery.reset.title' },
      },
      {
        // Requires a live session (unlike the rest of this layout, which is
        // guest-only): a vendor admin lands here only after a successful
        // login, to pick among their approved tenant workspaces.
        path: 'select-workspace',
        canMatch: [authGuard],
        loadComponent: () =>
          import('./pages/select-workspace/select-workspace.component').then(
            (module) => module.SelectWorkspaceComponent,
          ),
        data: { title: 'auth.selectWorkspace.title' },
      },
      {
        // Same authenticated-only rule as `select-workspace`: reached only
        // when `GET /vendor/tenant-workspaces` came back empty.
        path: 'no-workspace',
        canMatch: [authGuard],
        loadComponent: () =>
          import('./pages/no-workspace/no-workspace.component').then(
            (module) => module.NoWorkspaceComponent,
          ),
        data: { title: 'auth.noWorkspace.title' },
      },
      {
        // A genuinely public page with no tenant-dashboard equivalent: the
        // invitee has no session at all, so it is gated `guestGuard` like
        // `login`/`forgot-password`, not `authGuard`. `token` is read from the
        // query string by the page itself, not a route param — the link the
        // invite email sends is `/auth/accept-invite?token=...`.
        path: 'accept-invite',
        canMatch: [guestGuard],
        loadComponent: () =>
          import('@features/vendor-admin/pages/accept-invite/accept-invite.component').then(
            (module) => module.AcceptInviteComponent,
          ),
        data: { title: 'vendorStaff.acceptInvite.title' },
      },
      {
        path: 'logout',
        loadComponent: () =>
          import('./pages/logout/logout.component').then((module) => module.LogoutComponent),
        data: { title: 'auth.logout' },
      },
    ],
  },
];
