import { Routes } from '@angular/router';

import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { workspaceGuard } from '@core/guards/workspace.guard';
import { DASHBOARD_PERMISSIONS } from '@features/dashboard/dashboard.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { VENDOR_PROFILE_PERMISSIONS } from '@features/vendor-profile/vendor-profile.permissions';

/**
 * Application routes.
 *
 * Two top-level branches: the unauthenticated `auth` area, and the shell every
 * signed-in screen renders inside. Unlike the tenant/admin dashboards, the
 * shell is gated by **two** guards in sequence: `authGuard` (is there a
 * session at all) then `workspaceGuard` (has an active tenant workspace been
 * selected yet) — a vendor admin can be signed in but still need to pick or
 * wait on a workspace, so the shell must not render before that resolves.
 *
 * Each feature is a lazy child of the shell, gated by `permissionGuard`
 * reading `data.permission`, and carries `title` / `breadcrumb` i18n keys.
 *
 * Phase 1 scope: Dashboard, Vendor Profile/Settings, Products, Orders, plus
 * the vendor admin's own account settings. Later phases add Inventory,
 * Returns, Refunds, Shipping, Commission, Settlements, Invoices, Reviews,
 * Reports, Notifications, and staff/roles management — see
 * `C:\Users\mahmo\.claude\plans\angular-multitenancy-ecommerce-vendor-da-enumerated-squirrel.md`.
 */
export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard, workspaceGuard],
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/dashboard/dashboard.component').then(
            (module) => module.DashboardComponent,
          ),
        data: {
          permission: DASHBOARD_PERMISSIONS.show,
          title: 'dashboard.title',
          breadcrumb: 'dashboard.title',
        },
      },
      {
        path: 'products',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/products/products.routes').then((module) => module.productsRoutes),
        data: {
          permission: PRODUCT_PERMISSIONS.show,
          title: 'products.title',
          breadcrumb: 'products.title',
        },
      },
      {
        path: 'orders',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/orders/orders.routes').then((module) => module.ordersRoutes),
        data: {
          permission: ORDER_PERMISSIONS.show,
          title: 'orders.title',
          breadcrumb: 'orders.title',
        },
      },
      {
        path: 'vendor-profile',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-profile/vendor-profile.routes').then(
            (module) => module.vendorProfileRoutes,
          ),
        data: {
          permission: VENDOR_PROFILE_PERMISSIONS.profileView,
          title: 'vendorProfile.title',
          breadcrumb: 'vendorProfile.title',
        },
      },
      {
        // No `canMatch`: every signed-in vendor admin owns their own account
        // settings, regardless of role/permissions — same reasoning as the
        // tenant dashboard's `profile` route.
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
        data: { title: 'accountSettings.title', breadcrumb: 'accountSettings.title' },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
      // Both error pages render inside the shell, so a denied or mistyped URL
      // keeps the sidebar and header: the reader can go somewhere else without
      // first finding the one "back to dashboard" button. `permissionGuard`
      // redirects to `/forbidden`, which resolves here through the shell's
      // empty-path prefix.
      {
        path: 'forbidden',
        loadComponent: () =>
          import('@features/forbidden/forbidden.component').then(
            (module) => module.ForbiddenComponent,
          ),
        data: { title: 'errors.forbidden.title', breadcrumb: 'errors.forbidden.title' },
      },
      {
        path: '**',
        loadComponent: () =>
          import('@features/not-found/not-found.component').then(
            (module) => module.NotFoundComponent,
          ),
        data: { title: 'errors.notFound.title', breadcrumb: 'errors.notFound.title' },
      },
    ],
  },
  // Reached only when the shell did not match, which `authGuard`/`workspaceGuard`
  // turns into a login or workspace-selection redirect; it remains as the last
  // line for any URL the shell declines. With no chrome around it the page owns
  // the viewport.
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title', fullscreen: true },
  },
];
