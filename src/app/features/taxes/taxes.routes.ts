import { Routes } from '@angular/router';

/**
 * `Modules/Tax/routes/vendor-api.php` exposes two read-only routes
 * (`GET taxes`, `GET taxes/{id}`) gated by `auth:vendor-api` only — the
 * module ships no `config/vendor_acl.php`, so there is no permission key to
 * gate on here (no `canMatch`, same reasoning as `/profile`/`/notifications`).
 */
export const taxesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/tax-list/tax-list.component').then((module) => module.TaxListComponent),
    data: { title: 'taxes.list.title', breadcrumb: 'taxes.title' },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/tax-detail/tax-detail.component').then((module) => module.TaxDetailComponent),
    data: { title: 'taxes.detail.title', breadcrumb: 'taxes.detail.title' },
  },
];
