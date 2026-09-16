import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SHIPPING_PERMISSIONS } from './shipping.permissions';

/**
 * List and detail only. Creating a shipment happens from the Orders detail
 * page (`features/orders/pages/order-detail`), because it always needs an
 * `order_id` chosen up front — there is no create route in this feature.
 */
export const shippingRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/shipment-list/shipment-list.component').then(
        (module) => module.ShipmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPPING_PERMISSIONS.show,
      title: 'shipping.list.title',
      breadcrumb: 'shipping.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/shipment-detail/shipment-detail.component').then(
        (module) => module.ShipmentDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SHIPPING_PERMISSIONS.show,
      title: 'shipping.detail.title',
      breadcrumb: 'shipping.detail.title',
    },
  },
];
