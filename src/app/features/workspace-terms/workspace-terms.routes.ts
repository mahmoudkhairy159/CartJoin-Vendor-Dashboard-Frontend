import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { WORKSPACE_TERMS_PERMISSIONS } from './workspace-terms.permissions';

export const workspaceTermsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/workspace-terms/workspace-terms.component').then(
        (module) => module.WorkspaceTermsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WORKSPACE_TERMS_PERMISSIONS.show,
      title: 'workspaceTerms.title',
      breadcrumb: 'workspaceTerms.title',
    },
  },
];
