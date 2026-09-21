import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
  /**
   * The **full** record from `GET /vendor-payout-accounts/{id}`, never a list
   * row: only `show` returns `external_account_reference` unmasked, and the
   * form seeds a required field from it.
   */
  account: VendorPayoutAccount | null;
}

/** `StoreVendorPayoutAccountRequest`: `max:100` / `max:1000`. */
const PROVIDER_MAX_LENGTH = 100;
const REFERENCE_MAX_LENGTH = 1000;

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
  /** Mirrored onto the inputs so the cap is enforced at the keyboard, not only on submit. */
  readonly providerMaxLength = PROVIDER_MAX_LENGTH;
  readonly referenceMaxLength = REFERENCE_MAX_LENGTH;
  readonly verifiedVariant: StatusChipVariant = this.data.account?.is_verified
    ? 'success'
    : 'muted';

  get verifiedLabelMap(): Readonly<Record<number, string>> {
    return {
      1: this.translate.instant('vendorProfile.payoutAccounts.verified'),
      0: this.translate.instant('vendorProfile.payoutAccounts.unverified'),
    };
  }

  /**
   * `max:100` / `max:1000` mirror `Store`/`UpdateVendorPayoutAccountRequest`.
   * `optionalTrimmedTextLengthValidator` is deliberately *not* used: both
   * fields are `required` on store, so a value of spaces has to fail, and
   * `Validators.required` already rejects only the empty string — the trim
   * happens on submit instead.
   */
  readonly form = this.fb.group({
    provider: [
      this.data.account?.provider ?? '',
      [Validators.required, Validators.maxLength(PROVIDER_MAX_LENGTH)],
    ],
    external_account_reference: [
      this.data.account?.external_account_reference ?? '',
      [Validators.required, Validators.maxLength(REFERENCE_MAX_LENGTH)],
    ],
  });

  /**
   * Whether this edit would cost the account its verified badge.
   * `VendorPayoutAccountService::updateForVendor` force-sets `is_verified` to
   * false whenever the destination (provider or reference) changes, and
   * answers a message-only envelope — so nothing in the response tells the
   * reader it happened. Warning before the save is the only chance to.
   */
  readonly willResetVerification = signal(false);

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.willResetVerification.set(this.checkVerificationReset());
    });
  }

  private checkVerificationReset(): boolean {
    const account = this.data.account;
    if (!account?.is_verified) {
      return false;
    }
    const raw = this.form.getRawValue();
    return (
      raw.provider.trim() !== account.provider ||
      raw.external_account_reference.trim() !== account.external_account_reference
    );
  }

  error(controlName: 'provider' | 'external_account_reference'): string | null {
    return fieldError(this.form.controls[controlName], {
      maxlength:
        controlName === 'provider'
          ? 'vendorProfile.payoutAccounts.form.errors.providerTooLong'
          : 'vendorProfile.payoutAccounts.form.errors.referenceTooLong',
    });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorPayoutAccountPayload = {
      provider: raw.provider.trim(),
      external_account_reference: raw.external_account_reference.trim(),
    };

    const account = this.data.account;
    const request = account ? this.api.update(account.id, payload) : this.api.create(payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.dialogRef.close(true);
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, {
          form: this.form,
          // A duplicate `(vendor_id, tenant_id)` pair comes back as a 422 with
          // a `message` and **no `errors` object** — `DuplicatePayoutAccountException`
          // is rendered through `errorResponse([], $message, 422)`. The generic
          // 422 branch would therefore map nothing and echo raw backend English,
          // so it is named here as a translated, field-anchored message instead.
          statusMessages: {
            422: 'vendorProfile.payoutAccounts.form.errors.duplicate',
          },
          defaultMessage: 'errors.generic',
        }),
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
