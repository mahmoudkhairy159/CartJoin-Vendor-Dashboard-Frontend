import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { PAYOUT_PERMISSIONS } from './settlements.permissions';

/**
 * List and detail only — pure read, no write routes exist at all. A separate
 * top-level path from settlements (per the plan), even though both live in
 * the same feature folder.
 */
export const payoutsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payout-list/payout-list.component').then(
        (module) => module.PayoutListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYOUT_PERMISSIONS.show,
      title: 'settlements.payouts.list.title',
      breadcrumb: 'settlements.payouts.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/payout-detail/payout-detail.component').then(
        (module) => module.PayoutDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: PAYOUT_PERMISSIONS.show,
      title: 'settlements.payouts.detail.title',
      breadcrumb: 'settlements.payouts.detail.title',
    },
  },
];
