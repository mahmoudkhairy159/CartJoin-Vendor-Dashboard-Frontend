import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REVIEW_PERMISSIONS } from './reviews.permissions';

/**
 * Reviews and Questions are two separate top-level paths on this guard (no
 * shared parent route) — `Modules/Review/routes/vendor-api.php` exposes them
 * as unrelated resources (`/reviews*`, `/questions/{id}/answer`).
 */
export const reviewsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/review-list/review-list.component').then(
        (module) => module.ReviewListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.list.title',
      breadcrumb: 'reviews.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/review-detail/review-detail.component').then(
        (module) => module.ReviewDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.detail.title',
      breadcrumb: 'reviews.detail.title',
    },
  },
];

/**
 * **No vendor-scoped list/show route exists for questions at all** — only
 * `POST /questions/{question}/answer` (see `models/question.model.ts`).
 * `''` renders a static "not available on this dashboard yet" state rather
 * than a table (there is nothing to fetch). `:id` renders an answer-only
 * compose page — it never attempts a GET, since none exists; the id is
 * expected to arrive from elsewhere (e.g. a future notification deep link).
 *
 * Both routes are still gated by `reviews.show` for structural parity with
 * `reviewsRoutes`, even though nothing here actually reads a question.
 */
export const questionsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/question-list/question-list.component').then(
        (module) => module.QuestionListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.questions.title',
      breadcrumb: 'reviews.questions.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/question-detail/question-detail.component').then(
        (module) => module.QuestionDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.questions.detail.title',
      breadcrumb: 'reviews.questions.detail.title',
    },
  },
];
