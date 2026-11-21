import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, switchMap, take } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { maskAccountReference } from '@shared/utils/mask-account-reference';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  VendorPayoutAccount,
  VendorPayoutAccountPayload,
} from '../../models/vendor-payout-account.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';

export interface PayoutAccountFormDialogData {
  /** The full record is used only to compare a replacement reference. */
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
 *
 * **The saved reference is never shown again.** The full value is PII, so the
 * edit form starts blank with the masked tail for context; the reference is
 * only included in the payload when the vendor re-enters one. Saving ANY
 * effective change to a verified destination resets verification server-side
 * (`VendorPayoutAccountService::updateLockedAccount`), so a verified edit is
 * confirmed first with that consequence spelled out.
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
  private readonly dialog = inject(MatDialog);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<PayoutAccountFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<PayoutAccountFormDialogComponent, boolean>);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = this.data.account !== null;
  /** Mirrored onto the inputs so the cap is enforced at the keyboard, not only on submit. */
  readonly providerMaxLength = PROVIDER_MAX_LENGTH;
  readonly referenceMaxLength = REFERENCE_MAX_LENGTH;
  /** `•••• 1234` — identity context without ever showing the full value. */
  readonly maskedReference = maskAccountReference(this.data.account?.external_account_reference);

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
    provider: [this.data.account?.provider ?? '', [Validators.required, Validators.maxLength(PROVIDER_MAX_LENGTH)]],
    // Blank on edit — re-entering the full reference is the ONLY way to
    // change it, because the stored value is never echoed back.
    external_account_reference: [
      '',
      this.isEdit
        ? [Validators.maxLength(REFERENCE_MAX_LENGTH)]
        : [Validators.required, Validators.maxLength(REFERENCE_MAX_LENGTH)],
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
      this.willResetVerification.set(this.verificationWouldReset());
    });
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

    if (this.verificationWouldReset()) {
      // A verified destination is about to stop being verified — say so
      // before anything is sent.
      this.submitState.finish();
      this.confirmThenSubmit();
      return;
    }

    this.requestSave();
  }

  /**
   * Whether the payload would change anything the backend persists — an
   * unchanged save returns early server-side and leaves verification alone,
   * so it must not be gated behind a "verification resets" warning.
   */
  private verificationWouldReset(): boolean {
    const account = this.data.account;
    if (!account?.is_verified) {
      return false;
    }

    const raw = this.form.getRawValue();
    const reference = raw.external_account_reference.trim();
    return (
      raw.provider.trim() !== account.provider ||
      (reference !== '' && reference !== account.external_account_reference)
    );
  }

  private confirmThenSubmit(): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'vendorProfile.payoutAccounts.form.unverify.title',
          body: 'vendorProfile.payoutAccounts.form.unverify.body',
          confirmLabel: 'vendorProfile.payoutAccounts.form.unverify.confirm',
          destructive: false,
        },
        panelClass: 'app-dialog-panel',
      })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.submitState.begin(this.form);
          return this.saveRequest();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => this.handleSaveFailure(error),
      });
  }

  private requestSave(): void {
    this.saveRequest()
      .pipe(takeUntilDestroyed(this.destroyRef), take(1))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => this.handleSaveFailure(error),
      });
  }

  private handleSaveFailure(error: ApiError): void {
    if (!this.isEdit && error.statusCode === 422 && !Object.keys(error.errors ?? {}).length) {
      this.submitState.finish();
      this.submitState.setFormError('vendorProfile.payoutAccounts.form.errors.duplicate');
      return;
    }
    this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
  }

  private saveRequest() {
    const raw = this.form.getRawValue();
    const payload: VendorPayoutAccountPayload = { provider: raw.provider.trim() };
    const reference = raw.external_account_reference.trim();
    if (!this.isEdit || reference !== '') {
      // The stored reference is never echoed back, so on edit the key is
      // sent only when the vendor re-entered one; the backend keeps the
      // stored value otherwise (UpdateVendorPayoutAccountRequest `sometimes`).
      payload.external_account_reference = reference;
    }

    const account = this.data.account;
    return account ? this.api.update(account.id, payload) : this.api.create(payload);
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
