import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { RETURN_PERMISSIONS } from './returns.permissions';

/**
 * List and detail only. A return is opened by a customer, never a vendor —
 * there is nothing here to create, and nothing a vendor can delete.
 * `inspect` is a detail-page action (an advisory verdict on the vendor's own
 * lines), not a route of its own.
 */
export const returnsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/return-list/return-list.component').then(
        (module) => module.ReturnListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.list.title',
      breadcrumb: 'returns.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/return-detail/return-detail.component').then(
        (module) => module.ReturnDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: RETURN_PERMISSIONS.show,
      title: 'returns.detail.title',
      breadcrumb: 'returns.detail.title',
    },
  },
];
