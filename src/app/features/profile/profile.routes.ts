import { Routes } from '@angular/router';

import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

export const profileRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/settings/settings.component').then((module) => module.SettingsComponent),
    canDeactivate: [unsavedChangesGuard],
    data: { title: 'accountSettings.title', breadcrumb: 'accountSettings.title' },
  },
];
