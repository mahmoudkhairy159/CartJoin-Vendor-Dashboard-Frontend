import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { CORE_CONFIG_PAGE_PERMISSIONS } from './core-config.permissions';

/**
 * Single read-only page over `Modules/Core/routes/vendor-api.php`'s three
 * reference-data endpoints. A vendor can open the page with any section grant.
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
      permission: CORE_CONFIG_PAGE_PERMISSIONS,
      title: 'coreConfig.title',
      breadcrumb: 'coreConfig.title',
    },
  },
];
