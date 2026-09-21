import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import {
  VendorPayoutAccount,
  VendorPayoutAccountPayload,
} from '../../models/vendor-payout-account.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';

export interface PayoutAccountFormDialogData {
  account: VendorPayoutAccount | null;
}

/**
 * Create/edit form for one payout account. `is_verified` is rendered as a
 * read-only `status-chip` (edit only) — never an editable control, matching
 * the backend, which is admin-only for that field and strips it server-side
 * even if a payload includes it (`UpdateVendorPayoutAccountRequest`).
 */
@Component({
  selector: 'app-payout-account-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    AlertComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-account-form-dialog.component.html',
})
export class PayoutAccountFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorPayoutAccountsApiService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<PayoutAccountFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<PayoutAccountFormDialogComponent, boolean>);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = this.data.account !== null;
  readonly verifiedVariant: StatusChipVariant = this.data.account?.is_verified
    ? 'success'
    : 'muted';

  get verifiedLabelMap(): Readonly<Record<number, string>> {
    return {
      1: this.translate.instant('vendorProfile.payoutAccounts.verified'),
      0: this.translate.instant('vendorProfile.payoutAccounts.unverified'),
    };
  }

  readonly form = this.fb.group({
    provider: [
      this.data.account?.provider ?? '',
      [Validators.required, Validators.maxLength(100)],
    ],
    external_account_reference: [
      this.data.account?.external_account_reference ?? '',
      [Validators.required, Validators.maxLength(1000)],
    ],
  });

  error(controlName: 'provider' | 'external_account_reference'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorPayoutAccountPayload = {
      provider: raw.provider,
      external_account_reference: raw.external_account_reference,
    };

    const account = this.data.account;
    const request = account ? this.api.update(account.id, payload) : this.api.create(payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
