import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { EntityReference } from '@shared/utils/entity-destinations';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import { REVIEW_RESPONSE_MAX_LENGTH, Review, hasVendorResponse } from '../../models/review.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { reviewStatusLabels, reviewStatusVariant } from '../review-views';

/**
 * One review, from this vendor's point of view.
 *
 * **Respond is one-shot.** The backend rejects a second reply for a review
 * that already has one in `responses[]`
 * (`ReviewResponseRepository::vendorReplyExistsForReview()`) — the form below
 * is hidden the moment a response already exists, replaced by the existing
 * reply rendered read-only. There is no edit/delete route for a response,
 * ever.
 *
 * **`*appHasPermission` here is cosmetic only** — `reviews.show`/
 * `reviews.respond` are declared ACL keys but no `vendorPermission:`
 * middleware enforces them on this guard's routes. Hiding the reply button
 * for an unpermitted role is a UI nicety, not a real barrier; a call made
 * directly against the API would still succeed.
 *
 * Wrong-vendor ownership returns 404, never 403.
 */
@Component({
  selector: 'app-review-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './review-detail.component.html',
  styleUrl: './review-detail.component.scss',
})
export class ReviewDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly respondSubmit = createAsyncFormSubmit();

  readonly permissionsMap = REVIEW_PERMISSIONS;
  readonly responseMaxLength = REVIEW_RESPONSE_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly review = signal<Review | null>(null);
  readonly reviewId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => reviewStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('reviews.emptyValue'));

  readonly statusVariant = reviewStatusVariant;

  readonly respondBusy = this.respondSubmit.busy;
  readonly respondError = this.respondSubmit.formError;

  readonly images = computed(() => this.review()?.images ?? []);
  readonly responses = computed(() => this.review()?.responses ?? []);
  readonly hasResponse = computed(() => hasVendorResponse(this.review()));

  readonly productReference = computed<EntityReference>(() => ({
    type: 'product',
    id: this.review()?.product_id ?? null,
  }));

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(this.review()?.created_at ?? null, this.locale, 'long', this.dash()),
  );

  /**
   * `VendorRespondRequest::rules()` — `body => ['required', 'string',
   * 'max:3000']`. Both rules are mirrored exactly: the asterisk on the label
   * is real, and `REVIEW_RESPONSE_MAX_LENGTH` is the server's own 3000.
   */
  readonly respondForm = this.fb.group({
    body: this.fb.control<string>('', [
      Validators.required,
      Validators.maxLength(REVIEW_RESPONSE_MAX_LENGTH),
    ]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.reviewId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.reviewId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/reviews']);
  }

  bodyError(): string | null {
    return fieldError(this.respondForm.controls.body, { maxlength: 'validation.maxLength' });
  }

  submitResponse(): void {
    const id = this.reviewId();
    if (id === null) {
      return;
    }

    if (!this.respondSubmit.begin(this.respondForm)) {
      focusFirstInvalidControl(this.respondForm, this.host.nativeElement);
      return;
    }

    const body = this.respondForm.getRawValue().body.trim();

    this.api
      .respond(id, { body }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.respondSubmit.finish();
          this.toast.success('reviews.respond.success');
          // The route answers only the new response's id, so the review is
          // re-read to show the reply — this is also what confirms the
          // one-shot rule client-side going forward.
          this.reload();
        },
        error: (error: ApiError) => {
          this.respondSubmit.fail(error, {
            form: this.respondForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.review.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
