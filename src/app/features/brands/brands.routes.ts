import { Routes } from '@angular/router';

/**
 * `Modules/Brand/routes/vendor-api.php` exposes two read-only routes
 * (`GET brands`, `GET brands/{id}`); `brands.show` is the only key in
 * `Modules/Brand/config/vendor_acl.php`, held by the seeded Owner role.
 * Read-only — no create/edit routes exist to gate.
 */
export const brandsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/brand-list/brand-list.component').then((module) => module.BrandListComponent),
    data: { title: 'brands.list.title', breadcrumb: 'brands.title' },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/brand-detail/brand-detail.component').then((module) => module.BrandDetailComponent),
    data: { title: 'brands.detail.title', breadcrumb: 'brands.detail.title' },
  },
];
