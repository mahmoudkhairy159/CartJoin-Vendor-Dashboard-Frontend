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
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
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
import { QUESTION_ANSWER_MAX_LENGTH, ProductQuestion } from '../../models/question.model';
import { reviewProductLabel } from '../../models/review.model';
import { QuestionsApiService } from '../../services/questions-api.service';
import { ReviewsApiService } from '../../services/reviews-api.service';
import { questionStatusLabels, questionStatusVariant } from '../question-views';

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
  private readonly capabilityApi = inject(ReviewsApiService);
  private readonly session = inject(SessionStore);
  private readonly workspace = inject(WorkspaceStore);
  private readonly permissions = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly answerSubmit = createAsyncFormSubmit();

  private readonly accessRevision = signal(0);
  private readonly accessResult = signal<{
    scope: string;
    state: 'allowed' | 'denied' | 'error';
  } | null>(null);
  private readonly accessScope = computed(() => {
    const admin = this.session.vendorAdmin();
    const workspace = this.workspace.activeWorkspace();
    const credential = this.session.credential();
    if (
      !admin ||
      !workspace ||
      !credential ||
      this.questionId() === null ||
      !this.permissions.has(admin.role, REVIEW_PERMISSIONS.respond)
    ) {
      return null;
    }
    return JSON.stringify([
      admin.id,
      workspace.tenantId,
      credential.sessionId ?? credential.token,
      this.questionId(),
    ]);
  });
  readonly answerAccess = computed(() => {
    const scope = this.accessScope();
    const result = this.accessResult();
    return scope === null ? 'denied' : result?.scope === scope ? result.state : 'loading';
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
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      if (this.questionId() !== id) {
        this.question.set(null);
        this.answerForm.reset();
      }
      this.questionId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
    effect((cleanup) => {
      const scope = this.accessScope();
      const revision = this.accessRevision();
      const tenantId = this.workspace.activeWorkspace()?.tenantId;
      this.accessResult.set(null);
      if (scope === null) return;
      const context = new HttpContext()
        .set(SKIP_FORBIDDEN_TOAST, true)
        .set(SKIP_GLOBAL_LOADING, true);
      const request = untracked(() =>
        this.capabilityApi.replyAccess({ context }).subscribe({
          next: (response) => {
            if (scope !== this.accessScope() || revision !== this.accessRevision()) return;
            const decision =
              response?.tenant_id === tenantId &&
              response?.features?.find((item) => item.key === 'vendor.questions.answer');
            this.accessResult.set({
              scope,
              state: decision ? (decision.available ? 'allowed' : 'denied') : 'error',
            });
          },
          error: () => {
            if (scope === this.accessScope() && revision === this.accessRevision()) {
              this.accessResult.set({ scope, state: 'error' });
            }
          },
        }),
      );
      cleanup(() => request.unsubscribe());
    });
  }

  refreshAccess(): void {
    this.accessResult.set(null);
    this.accessRevision.update((value) => value + 1);
  }

  reload(): void {
    const id = this.questionId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/questions']);
  }

  answerFieldError(): string | null {
    return fieldError(this.answerForm.controls.answer, { maxlength: 'validation.maxLength' });
  }

  submitAnswer(): void {
    const id = this.questionId();
    if (id === null || this.answerAccess() !== 'allowed') {
      return;
    }

    if (!this.answerSubmit.begin(this.answerForm)) {
      focusFirstInvalidControl(this.answerForm, this.host.nativeElement);
      return;
    }

    const answer = this.answerForm.getRawValue().answer.trim();

    this.api
      .answer(id, { answer }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.answerSubmit.finish();
          this.toast.success('reviews.questions.answer.success');
          // The route answers only the new answer's id — the question is
          // re-read to show it, which also confirms the one-shot UI rule
          // going forward.
          this.reload();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 403) this.refreshAccess();
          this.answerSubmit.fail(error, {
            form: this.answerForm,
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
          if (this.questionId() !== id) return;
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.question.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (this.questionId() !== id) return of(undefined);
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
