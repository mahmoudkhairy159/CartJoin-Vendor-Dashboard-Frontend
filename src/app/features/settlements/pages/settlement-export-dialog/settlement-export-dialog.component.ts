import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  ExportSettlementPayload,
  SettlementsApiService,
} from '../../services/settlements-api.service';

/**
 * `POST /settlements/export` — fire-and-forget (`ExportSettlementRequest`:
 * `currency_id` required int, `from`/`to` required dates, `to` after `from`).
 * The response is `202 Accepted` with a **message only** — no job id, no
 * polling, no download URL. This form dialog is itself the confirmation step;
 * submitting it is the "confirm export" action. On success the caller (the
 * settlement list) toasts and shows generic "you'll be notified" copy — the
 * actual delivery mechanism (email/notification/elsewhere) is unconfirmed.
 *
 * Deliberately NOT routed through `ExportButtonComponent`/
 * `core/api/export-job.service.ts` — this isn't the async-job-with-polling
 * pattern Reports uses.
 */
@Component({
  selector: 'app-settlement-export-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    ActionButtonComponent,
    EntitySelectComponent,
  ],
  templateUrl: './settlement-export-dialog.component.html',
  styleUrl: './settlement-export-dialog.component.scss',
})
export class SettlementExportDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SettlementsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly dialogRef = inject(MatDialogRef<SettlementExportDialogComponent, boolean>);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.currenciesApi.dropdown(query);

  readonly form = this.fb.group(
    {
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: ['', Validators.required],
      to: ['', Validators.required],
    },
    // `to` is `after:from`, strictly — a single-day range with `from === to`
    // is a 422, and before this the only way to find that out was to submit.
    // `allowEqual` is left at its default `false` for exactly that reason.
    { validators: [dateRangeValidator('from', 'to')] },
  );

  error(controlName: 'currency_id' | 'from' | 'to'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  /**
   * Rendered on `to`, the field the backend rejects. Its own copy rather than
   * the shared `validation.dateRange`, which says "on or after" and would
   * describe `after_or_equal` — not this rule.
   */
  rangeOrderError(): string | null {
    return this.form.hasError('dateRange') ? 'settlements.export.errors.rangeOrder' : null;
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.currency_id === null) {
      this.submitState.finish();
      return;
    }

    const payload: ExportSettlementPayload = {
      currency_id: raw.currency_id,
      from: raw.from,
      to: raw.to,
    };

    this.api
      .exportStatement(payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.dialogRef.close(true);
        },
        error: (error: ApiError) =>
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
