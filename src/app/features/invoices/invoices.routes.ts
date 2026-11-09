import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVOICE_PERMISSIONS } from './invoices.permissions';

export const invoicesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/invoice-list/invoice-list.component').then(
        (module) => module.InvoiceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.list.title',
      breadcrumb: 'invoices.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/invoice-detail/invoice-detail.component').then(
        (module) => module.InvoiceDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.details.title',
      breadcrumb: 'invoices.details.title',
    },
  },
];
