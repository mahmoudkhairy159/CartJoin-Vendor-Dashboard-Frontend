import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { ORDER_PERMISSIONS } from './orders.permissions';

/**
 * List and detail only. A vendor cannot create, edit or delete an order — a
 * customer places it, and it may include other vendors' items besides this
 * one's. What a vendor admin does to an order happens through the
 * status-update action on the detail page.
 */
export const ordersRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/order-list/order-list.component').then((module) => module.OrderListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.list.title',
      breadcrumb: 'orders.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/order-detail/order-detail.component').then(
        (module) => module.OrderDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: ORDER_PERMISSIONS.show,
      title: 'orders.detail.title',
      breadcrumb: 'orders.detail.title',
    },
  },
];
