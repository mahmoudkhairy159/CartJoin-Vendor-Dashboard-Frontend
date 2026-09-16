import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVOICE_PERMISSIONS } from './invoices.permissions';

/**
 * List only — `Modules/Invoice/routes/vendor-api.php` exposes just
 * `GET /invoices`. There is no detail/show route and no PDF download
 * endpoint, so there is nothing to link a `:id` route to; interesting nested
 * data (`items[]`, buyer address) is surfaced via a read-only dialog from the
 * list instead.
 */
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
];
