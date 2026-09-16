import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { VENDOR_ROLE_PERMISSIONS } from './vendor-admin.permissions';

/**
 * `list-dropdown` is a service method (`VendorRolesApiService.listDropdown()`
 * — inherited from `CrudApiService`) feeding `entity-select` elsewhere, not a
 * page of its own, so the four CRUD routes below are everything this feature
 * needs.
 */
export const rolesRoutes: Routes = createCrudRoutes({
  namespace: 'vendorRoles',
  permissions: VENDOR_ROLE_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/vendor-role-list/vendor-role-list.component').then(
        (module) => module.VendorRoleListComponent,
      ),
    form: () =>
      import('./pages/vendor-role-form/vendor-role-form.component').then(
        (module) => module.VendorRoleFormComponent,
      ),
    detail: () =>
      import('./pages/vendor-role-detail/vendor-role-detail.component').then(
        (module) => module.VendorRoleDetailComponent,
      ),
  },
});
