import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { CORE_CONFIG_PERMISSIONS } from './core-config.permissions';

/**
 * Single read-only page over `Modules/Core/routes/vendor-api.php`'s three
 * reference-data endpoints. Gated on `vendor.configs.show` at the route
 * level (the page's primary section); the colors/tags sections are further
 * gated individually inside the component via `*appHasPermission`, so a
 * vendor missing one of those two keys still sees the page and the other
 * sections.
 */
export const coreConfigRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/core-config/core-config.component').then(
        (module) => module.CoreConfigComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CORE_CONFIG_PERMISSIONS.configsShow,
      title: 'coreConfig.title',
      breadcrumb: 'coreConfig.title',
    },
  },
];
