import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { createCrudRoutes } from '@shared/utils/crud-routes';
import { VENDOR_STAFF_PERMISSIONS } from './vendor-admin.permissions';

/**
 * `createCrudRoutes()` only asks for `{show, create, update}` — the extra
 * `destroy`/`export`/`import` keys on {@link VENDOR_STAFF_PERMISSIONS} are
 * harmless to pass alongside them (the helper reads only the three it
 * declares) and are used directly by the list/detail/form components instead
 * of gating a route.
 *
 * The `invites` list is its own route, hand-appended: it is a sibling
 * sub-resource, not part of the four-route CRUD shape, and has no detail page
 * (resend/revoke are row actions on the list itself).
 */
export const staffRoutes: Routes = [
  {
    path: 'invites',
    loadComponent: () =>
      import('./pages/vendor-admin-invite-list/vendor-admin-invite-list.component').then(
        (module) => module.VendorAdminInviteListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: VENDOR_STAFF_PERMISSIONS.show,
      title: 'vendorStaff.invites.list.title',
      breadcrumb: 'vendorStaff.invites.title',
    },
  },
  ...createCrudRoutes({
    namespace: 'vendorStaff',
    permissions: VENDOR_STAFF_PERMISSIONS,
    loaders: {
      list: () =>
        import('./pages/vendor-admin-list/vendor-admin-list.component').then(
          (module) => module.VendorAdminListComponent,
        ),
      form: () =>
        import('./pages/vendor-admin-form/vendor-admin-form.component').then(
          (module) => module.VendorAdminFormComponent,
        ),
      detail: () =>
        import('./pages/vendor-admin-detail/vendor-admin-detail.component').then(
          (module) => module.VendorAdminDetailComponent,
        ),
    },
  }),
];
