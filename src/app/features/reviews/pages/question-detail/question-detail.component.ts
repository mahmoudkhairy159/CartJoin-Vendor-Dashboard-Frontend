import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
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
import { QUESTION_ANSWER_MAX_LENGTH, ProductQuestion } from '../../models/question.model';
import { reviewProductLabel } from '../../models/review.model';
import { QuestionsApiService } from '../../services/questions-api.service';
import { VENDOR_QUESTION_ANSWER, VendorFeatureAccessStore } from '../../services/vendor-feature-access.store';
import { questionStatusLabels, questionStatusVariant } from '../question-views';

interface QuestionScope {
  workspace: string;
  questionId: number;
}

/**
 * One question, from this vendor's point of view.
 *
 * **Answering has no server-side one-shot guard** (no uniqueness check in
 * `ProductAnswerController::answer()`), but the form is hidden once
 * `answers[]` is non-empty anyway for UX consistency, matching how
 * `review-detail` treats its own one-shot reply. Since the answer POST
 * response is only `{id}`, the question is re-read (`show`) after a
 * successful submit to confirm what is actually stored.
 *
 * Wrong-vendor ownership returns 404, never 403.
 */
@Component({
  selector: 'app-question-detail',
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
    StatusChipComponent,
  ],
  templateUrl: './question-detail.component.html',
  styleUrl: './question-detail.component.scss',
})
export class QuestionDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(QuestionsApiService);
  private readonly access = inject(VendorFeatureAccessStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly answerSubmit = createAsyncFormSubmit();

  private questionRequest?: Subscription;
  private answerRequest?: Subscription;
  private readonly scope = computed<QuestionScope | null>(() => {
    const workspace = this.access.scope();
    const questionId = this.questionId();
    return workspace && questionId !== null ? { workspace, questionId } : null;
  });

  readonly hasAnswerPermission = this.access.hasReplyPermission;
  private readonly answerDecision = computed(() => this.access.decision(VENDOR_QUESTION_ANSWER));
  readonly answerAccess = computed(() => {
    const state = this.answerDecision().state;
    return state === 'available' ? 'allowed' : state;
  });
  readonly answerAccessMessage = computed(() => {
    const decision = this.answerDecision();
    return decision.state === 'denied'
      ? 'questionAnswerAccess.reasons.' + decision.reason
      : 'questionAnswerAccess.' + decision.state;
  });
  readonly answerMaxLength = QUESTION_ANSWER_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly question = signal<ProductQuestion | null>(null);
  readonly questionId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => questionStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('reviews.emptyValue'));

  readonly statusVariant = questionStatusVariant;

  readonly answerBusy = this.answerSubmit.busy;
  readonly answerError = this.answerSubmit.formError;

  readonly answers = computed(() => this.question()?.answers ?? []);
  readonly hasAnswer = computed(() => this.answers().length > 0);

  readonly productReference = computed<EntityReference>(() => ({
    type: 'product',
    id: this.question()?.product_id ?? null,
  }));
  readonly productLabel = reviewProductLabel;

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(this.question()?.created_at ?? null, this.locale, 'long', this.dash()),
  );

  readonly answerForm = this.fb.group({
    answer: this.fb.control<string>('', [
      Validators.required,
      Validators.maxLength(QUESTION_ANSWER_MAX_LENGTH),
    ]),
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.questionId.set(numericRouteId(params.get('id')));
    });

    effect((cleanup) => {
      const scope = this.scope();
      this.question.set(null);
      this.answerSubmit.finish();
      this.answerSubmit.setFormError(null);
      untracked(() => this.answerForm.reset());
      if (!scope) {
        this.status.set(this.questionId() === null ? 'not-found' : 'loading');
        return;
      }

      untracked(() => this.load(scope));
      cleanup(() => {
        this.questionRequest?.unsubscribe();
        this.answerRequest?.unsubscribe();
      });
    });
  }

  refreshAccess(): void {
    this.access.refresh();
  }

  reload(): void {
    const scope = this.scope();
    if (scope) this.load(scope);
  }

  backToList(): void {
    void this.router.navigate(['/questions']);
  }

  answerFieldError(): string | null {
    return fieldError(this.answerForm.controls.answer, { maxlength: 'validation.maxLength' });
  }

  submitAnswer(): void {
    const scope = this.scope();
    if (!scope || this.answerAccess() !== 'allowed' || this.status() !== 'ready' || this.hasAnswer()) {
      return;
    }

    if (!this.answerSubmit.begin(this.answerForm)) {
      focusFirstInvalidControl(this.answerForm, this.host.nativeElement);
      return;
    }

    const answer = this.answerForm.getRawValue().answer.trim();

    this.answerRequest = this.api
      .answer(scope.questionId, { answer }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.scope() !== scope) return;
          this.answerSubmit.finish();
          this.toast.success('reviews.questions.answer.success');
          // The route answers only the new answer's id — the question is
          // re-read to show it, which also confirms the one-shot UI rule
          // going forward.
          this.reload();
        },
        error: (error: ApiError) => {
          if (this.scope() !== scope) return;
          if (this.access.refreshAfterDenial(error, VENDOR_QUESTION_ANSWER, scope.workspace)) {
            this.answerSubmit.finish();
            return;
          }
          this.answerSubmit.fail(error, {
            form: this.answerForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  private load(scope: QuestionScope): void {
    this.questionRequest?.unsubscribe();
    this.status.set('loading');

    this.questionRequest = this.api
      .show(scope.questionId)
      .pipe(
        tap((found) => {
          if (this.scope() !== scope) return;
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.question.set(found);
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
