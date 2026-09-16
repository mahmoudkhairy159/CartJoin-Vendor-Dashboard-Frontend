import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { COMMISSION_PERMISSIONS } from './commissions.permissions';

/**
 * List, detail and the unscoped adjustments ledger — all `commission.show`,
 * all read-only (no write route exists on this guard at all).
 *
 * `adjustments` is declared **before** `:id`, mirroring the tenant
 * dashboard's own `commissions.routes.ts`, so the word is never captured as a
 * numeric commission id.
 */
export const commissionsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/commission-list/commission-list.component').then(
        (module) => module.CommissionListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.list.title',
      breadcrumb: 'commissions.title',
    },
  },
  {
    // Before `:id`, or the word is captured as a commission id. The tenant
    // dashboard exposes this same unscoped ledger as its own top-level route
    // (`commission-adjustments`); here it nests under `commissions` instead
    // since the vendor guard has no sibling `commission-rules`/`tools` routes
    // to keep it apart from.
    path: 'adjustments',
    loadComponent: () =>
      import('./pages/commission-adjustment-list/commission-adjustment-list.component').then(
        (module) => module.CommissionAdjustmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.adjustments.title',
      breadcrumb: 'commissions.adjustments.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/commission-detail/commission-detail.component').then(
        (module) => module.CommissionDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.detail.title',
      breadcrumb: 'commissions.detail.title',
    },
  },
];
