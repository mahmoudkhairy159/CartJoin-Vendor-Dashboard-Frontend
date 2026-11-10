import { Routes } from '@angular/router';

/**
 * `Modules/Category/routes/vendor-api.php` exposes read-only routes
 * (`GET category/categories`, `/tree`, `/{id}`) gated by `auth:vendor-api`
 * only — the module ships no `config/vendor_acl.php`, so there is no
 * permission key to gate on here (same reasoning as `/taxes`).
 * Read-only — no create/edit routes exist to gate.
 */
export const categoriesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/category-list/category-list.component').then(
        (module) => module.CategoryListComponent,
      ),
    data: { title: 'categories.list.title', breadcrumb: 'categories.title' },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/category-detail/category-detail.component').then(
        (module) => module.CategoryDetailComponent,
      ),
    data: { title: 'categories.detail.title', breadcrumb: 'categories.detail.title' },
  },
];
