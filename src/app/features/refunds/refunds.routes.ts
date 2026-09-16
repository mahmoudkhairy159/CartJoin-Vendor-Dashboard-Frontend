import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REFUND_PERMISSIONS } from './refunds.permissions';

/** List and detail only — pure read, no write routes exist at all. */
export const refundsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/refund-list/refund-list.component').then(
        (module) => module.RefundListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.list.title',
      breadcrumb: 'refunds.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/refund-detail/refund-detail.component').then(
        (module) => module.RefundDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REFUND_PERMISSIONS.show,
      title: 'refunds.detail.title',
      breadcrumb: 'refunds.detail.title',
    },
  },
];
