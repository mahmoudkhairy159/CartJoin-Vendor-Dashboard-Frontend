import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { numericRouteId } from '@shared/utils/route-params';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';
import { QUESTION_ANSWER_MAX_LENGTH } from '../../models/question.model';
import { QuestionsApiService } from '../../services/questions-api.service';

/**
 * Answer-only compose page for one question id.
 *
 * **There is no GET route to load the question's own text/status** — see
 * `models/question.model.ts` and `services/questions-api.service.ts`. This
 * page therefore never fetches anything; it only knows the id from the
 * route, and offers the one write the backend actually supports (`POST
 * questions/{question}/answer`). Wrong-vendor ownership on that POST still
 * returns 404, never 403 — surfaced here as a not-found-style alert since
 * there is no `detail-page`/`app-not-found-state` to switch to without a
 * `PageStatus` driven by a GET this page never performs.
 *
 * Not enforced one-shot server-side (no uniqueness check in
 * `ProductAnswerController::answer()`), but the form is hidden after a
 * successful submit anyway for UX consistency — only one POST route exists
 * either way. Since the response is only `{id}`, the "submitted" panel below
 * is explicitly labelled as the vendor's own submitted text, not a confirmed
 * read of what is actually stored (there is nothing to re-fetch).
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
    HasPermissionDirective,
  ],
  templateUrl: './question-detail.component.html',
  styleUrl: './question-detail.component.scss',
})
export class QuestionDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(QuestionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly answerSubmit = createAsyncFormSubmit();

  readonly permissionsMap = REVIEW_PERMISSIONS;
  readonly answerMaxLength = QUESTION_ANSWER_MAX_LENGTH;

  readonly questionId = signal<number | null>(null);
  readonly submittedAnswer = signal<string | null>(null);

  readonly answerBusy = this.answerSubmit.busy;
  readonly answerError = this.answerSubmit.formError;

  readonly answerForm = this.fb.group({
    answer: this.fb.control<string>('', [Validators.required, Validators.maxLength(QUESTION_ANSWER_MAX_LENGTH)]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.questionId.set(numericRouteId(params.get('id')));
    });
  }

  backToList(): void {
    void this.router.navigate(['/questions']);
  }

  answerFieldError(): string | null {
    return fieldError(this.answerForm.controls.answer, { maxlength: 'validation.maxLength' });
  }

  submitAnswer(): void {
    const id = this.questionId();
    if (id === null) {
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
          // The route answers only the new answer's id, and there is no GET
          // route to re-read the question — this is the submitted text, not
          // a confirmed read of what is stored.
          this.submittedAnswer.set(answer);
        },
        error: (error: ApiError) => {
          this.answerSubmit.fail(error, {
            form: this.answerForm,
            defaultMessage: 'errors.generic',
            statusMessages: { 404: 'reviews.questions.notFound.description' },
          });
        },
      });
  }
}
