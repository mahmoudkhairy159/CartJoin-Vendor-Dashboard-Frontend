import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { VENDOR_PROFILE_PERMISSIONS } from './vendor-profile.permissions';

/**
 * A single fixed detail-with-tabs page, not `createCrudRoutes` — there is no
 * list, no `new`, no `:id`. The four screens (profile, addresses, documents,
 * payout accounts) are switched **within** one route by
 * `app-detail-tabs`, which is query-param-driven (`?tab=addresses`, etc.),
 * not routed children with their own path segments — that is the actual
 * shared component's API (see `shared/components/detail-tabs`), which every
 * other multi-tab detail screen in this codebase (`tenant-branch-detail`,
 * `product-detail`, …) already follows the same way. Each tab is still its
 * own standalone component file under `pages/`.
 *
 * Gated on `profileView` at the route level (the profile tab is the default);
 * `app-detail-tabs` additionally hides a tab whose own `permission` the
 * signed-in vendor admin lacks (see `VendorProfileShellComponent.tabs`).
 */
export const vendorProfileRoutes: Routes = [
  {
    path: '',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./pages/vendor-profile-shell/vendor-profile-shell.component').then(
        (module) => module.VendorProfileShellComponent,
      ),
    data: {
      permission: VENDOR_PROFILE_PERMISSIONS.profileView,
      title: 'vendorProfile.title',
      breadcrumb: 'vendorProfile.title',
    },
  },
];
