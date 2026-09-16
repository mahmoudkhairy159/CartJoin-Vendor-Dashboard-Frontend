import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SETTLEMENT_PERMISSIONS } from './settlements.permissions';

/**
 * List and detail only — pure read, no write routes exist at all
 * (`Modules/SettlementPayout/routes/vendor-api.php`). Export is a
 * button/dialog on the list page, not a route.
 */
export const settlementsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/settlement-list/settlement-list.component').then(
        (module) => module.SettlementListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_PERMISSIONS.show,
      title: 'settlements.list.title',
      breadcrumb: 'settlements.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/settlement-detail/settlement-detail.component').then(
        (module) => module.SettlementDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SETTLEMENT_PERMISSIONS.show,
      title: 'settlements.detail.title',
      breadcrumb: 'settlements.detail.title',
    },
  },
];
