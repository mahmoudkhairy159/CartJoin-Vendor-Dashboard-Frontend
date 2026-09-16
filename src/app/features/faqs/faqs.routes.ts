import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { FAQ_PERMISSIONS } from './faqs.permissions';

/**
 * `Modules/Faqs/routes/vendor-api.php` exposes `faqs` and `faq-categories`
 * as two separate resources; the vendor-facing page reads both to render one
 * grouped list, so this single route is gated on `faqs.show` (the FAQs
 * themselves are the page's primary content — a vendor without
 * `faq-categories.show` still sees FAQs, just without category names).
 */
export const faqsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/faq-list/faq-list.component').then((module) => module.FaqListComponent),
    canMatch: [permissionGuard],
    data: {
      permission: FAQ_PERMISSIONS.show,
      title: 'faqs.title',
      breadcrumb: 'faqs.title',
    },
  },
];
