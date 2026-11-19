import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { FinanceStatement, FinanceStatementApi } from '@core/api/finance-statement-api.service';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { formWriteOptions } from '@shared/forms/form-write-options';

@Component({
  selector: 'app-settlement-export-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    EntitySelectComponent,
    ExportButtonComponent,
  ],
  templateUrl: './settlement-export-dialog.component.html',
})
export class SettlementExportDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly dialogRef = inject(MatDialogRef<SettlementExportDialogComponent>);

  readonly resource = inject<FinanceStatement>(MAT_DIALOG_DATA);
  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.currenciesApi.dropdown(query);

  readonly form = this.fb.group(
    {
      currency_id: this.fb.control<number | null>(null, Validators.required),
      from: ['', Validators.required],
      to: ['', Validators.required],
    },
    { validators: dateRangeValidator('from', 'to') },
  );

  readonly exportApi = inject(FinanceStatementApi).source(
    this.resource,
    () => {
      const { currency_id, from, to } = this.form.getRawValue();
      return { currency_id: currency_id!, from, to };
    },
    formWriteOptions().context,
  );

  close(): void {
    this.dialogRef.close();
  }
}
