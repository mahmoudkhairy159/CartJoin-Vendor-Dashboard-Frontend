import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';

/**
 * Hand-written, not `createCrudRoutes`: balances is list-only and adjustments
 * has no detail or edit route, so the three routes share no CRUD shape.
 * `Modules/Inventory/routes/vendor-api.php` exposes exactly
 * `GET inventory/balances`, `GET inventory/adjustments` and
 * `POST inventory/adjustments`.
 *
 * Both adjustment routes are gated on `inventory.adjustments.create` because
 * that is what the backend gates *both* its actions on — see
 * `inventory-adjustment-list.component.ts` for why the read uses a `.create`
 * key.
 */
export const inventoryRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/inventory-balance-list/inventory-balance-list.component').then(
        (module) => module.InventoryBalanceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.balancesShow,
      title: 'inventory.list.title',
      breadcrumb: 'inventory.title',
    },
  },
  {
    path: 'adjustments',
    loadComponent: () =>
      import('./pages/inventory-adjustment-list/inventory-adjustment-list.component').then(
        (module) => module.InventoryAdjustmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.adjustmentsCreate,
      title: 'inventory.adjustments.title',
      breadcrumb: 'inventory.adjustments.title',
    },
  },
  {
    path: 'adjust',
    loadComponent: () =>
      import('./pages/inventory-adjustment-form/inventory-adjustment-form.component').then(
        (module) => module.InventoryAdjustmentFormComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVENTORY_PERMISSIONS.adjustmentsCreate,
      title: 'inventory.adjustmentForm.title',
      breadcrumb: 'inventory.adjustmentForm.title',
    },
  },
];
