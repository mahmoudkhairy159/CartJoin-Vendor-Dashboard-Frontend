import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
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
import { REVIEW_RESPONSE_MAX_LENGTH, Review, hasVendorResponse, reviewImageUrl, reviewProductLabel } from '../../models/review.model';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { VENDOR_REVIEW_REPLY, VendorFeatureAccessStore } from '../../services/vendor-feature-access.store';
import { reviewStatusLabels, reviewStatusVariant } from '../review-views';

interface ReviewScope {
  workspace: string;
  reviewId: number;
}

interface ReplyAccess {
  state: 'available' | 'loading' | 'denied' | 'error';
  message: string;
}

const ACCESS_LOADING: ReplyAccess = { state: 'loading', message: 'reviews.respond.access.loading' };
const ACCESS_ERROR: ReplyAccess = { state: 'error', message: 'reviews.respond.access.unverified' };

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
 * Wrong-vendor ownership returns 404, never 403.
 */
@Component({
  selector: 'app-review-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImagePreviewComponent,
    AppImageComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './review-detail.component.html',
  styleUrl: './review-detail.component.scss',
})
export class ReviewDetailComponent {
  protected readonly imageUrl = reviewImageUrl;
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReviewsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly access = inject(VendorFeatureAccessStore);
  private readonly respondSubmit = createAsyncFormSubmit();
  private reviewRequest?: Subscription;
  private replyRequest?: Subscription;
  private readonly scope = computed<ReviewScope | null>(() => {
    const workspace = this.access.scope();
    const reviewId = this.reviewId();
    return workspace && reviewId !== null ? { workspace, reviewId } : null;
  });
  readonly hasReplyPermission = this.access.hasReplyPermission;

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
  readonly replyAccess = computed<ReplyAccess>(() => {
    const decision = this.access.decision(VENDOR_REVIEW_REPLY);
    switch (decision.state) {
      case 'available':
        return { state: 'available', message: '' };
      case 'denied':
        return { state: 'denied', message: 'reviews.respond.access.' + decision.reason };
      case 'error':
        return ACCESS_ERROR;
      default:
        return ACCESS_LOADING;
    }
  });

  readonly productReference = computed<EntityReference>(() => ({
    type: 'product',
    id: this.review()?.product_id ?? null,
  }));
  readonly productLabel = reviewProductLabel;

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(this.review()?.created_at ?? null, this.locale, 'long', this.dash()),
  );

  readonly respondForm = this.fb.group({
    body: this.fb.control<string>('', [Validators.required, Validators.maxLength(REVIEW_RESPONSE_MAX_LENGTH)]),
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.reviewId.set(numericRouteId(params.get('id')));
    });

    effect((onCleanup) => {
      const scope = this.scope();
      this.review.set(null);
      this.respondSubmit.finish();
      this.respondSubmit.setFormError(null);
      untracked(() => this.respondForm.reset());
      if (scope === null) {
        this.status.set(this.reviewId() === null ? 'not-found' : 'loading');
        return;
      }
      untracked(() => this.load(scope));
      onCleanup(() => {
        this.reviewRequest?.unsubscribe();
        this.replyRequest?.unsubscribe();
      });
    });
  }

  reload(): void {
    const scope = this.scope();
    if (scope !== null) {
      this.load(scope);
    }
  }

  refreshReplyAccess(): void {
    this.access.refresh();
  }

  backToList(): void {
    void this.router.navigate(['/reviews']);
  }

  bodyError(): string | null {
    return fieldError(this.respondForm.controls.body, { maxlength: 'validation.maxLength' });
  }

  submitResponse(): void {
    const scope = this.scope();
    if (scope === null || this.replyAccess().state !== 'available' || this.status() !== 'ready' || this.hasResponse()) {
      return;
    }

    if (!this.respondSubmit.begin(this.respondForm)) {
      focusFirstInvalidControl(this.respondForm, this.host.nativeElement);
      return;
    }

    const body = this.respondForm.getRawValue().body.trim();

    this.replyRequest = this.api
      .respond(scope.reviewId, { body }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.scope() !== scope) return;
          this.respondSubmit.finish();
          this.toast.success('reviews.respond.success');
          // The route answers only the new response's id, so the review is
          // re-read to show the reply — this is also what confirms the
          // one-shot rule client-side going forward.
          this.reload();
        },
        error: (error: ApiError) => {
          if (this.scope() !== scope) return;
          if (this.access.refreshAfterDenial(error, VENDOR_REVIEW_REPLY, scope.workspace)) {
            this.respondSubmit.finish();
            return;
          }
          this.respondSubmit.fail(error, {
            form: this.respondForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  private load(scope: ReviewScope): void {
    this.reviewRequest?.unsubscribe();
    this.status.set('loading');

    this.reviewRequest = this.api
      .show(scope.reviewId)
      .pipe(
        tap((found) => {
          if (this.scope() !== scope) return;
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.review.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (this.scope() !== scope) return of(undefined);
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
