import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { REVIEW_PERMISSIONS } from '../../reviews.permissions';

/**
 * **No vendor-scoped list route exists for questions.** Confirmed against
 * `Modules/Review/routes/vendor-api.php`: the only vendor Q&A route is `POST
 * questions/{question}/answer` — there is no `GET questions`. This page
 * cannot render a table, because there is nothing to fetch.
 *
 * What it offers instead: an explanation of the gap, and a quick-jump to a
 * specific question's answer page by id (the id is expected to come from
 * elsewhere — e.g. a future notification deep link — since this dashboard has
 * no way to discover question ids on its own).
 *
 * This is a genuine backend gap, not a frontend simplification — flagged in
 * the delivery report for a future backend fast-follow (`GET questions`,
 * `GET questions/{question}`, scoped like `ReviewResponseController`).
 */
@Component({
  selector: 'app-question-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, ActionButtonComponent, AlertComponent, EntityCardComponent],
  templateUrl: './question-list.component.html',
  styleUrl: './question-list.component.scss',
})
export class QuestionListComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  readonly permissionsMap = REVIEW_PERMISSIONS;

  readonly jumpForm = this.fb.group({
    questionId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
  });

  openQuestion(): void {
    this.jumpForm.markAllAsTouched();
    if (this.jumpForm.invalid) {
      return;
    }

    const { questionId } = this.jumpForm.getRawValue();
    if (questionId) {
      void this.router.navigate(['/questions', questionId]);
    }
  }
}
