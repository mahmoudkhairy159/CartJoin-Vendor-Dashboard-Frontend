import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVENTORY_PERMISSIONS } from './inventory.permissions';

/**
 * Hand-written, not `createCrudRoutes`: balances is list-only and adjustments
 * is create-only, so the two routes share no CRUD shape. There is no
 * adjustment list/detail/edit route — `Modules/Inventory/routes/vendor-api.php`
 * exposes only `GET inventory/balances` and `POST inventory/adjustments`.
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
