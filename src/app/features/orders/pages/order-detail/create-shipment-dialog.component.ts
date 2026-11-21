import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { CreateShipmentPayload } from '@features/shipping/models/shipment.model';
import { ShippingApiService } from '@features/shipping/services/shipping-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { httpUrlValidator } from '@shared/validators/url.validator';

export interface CreateShipmentDialogData {
  orderId: number;
}

/** `max:255` on every string field of `StoreVendorShipmentRequest`. */
const TEXT_MAX_LENGTH = 255;

/**
 * The vendor's only entry point for creating a shipment (`vendor.shipments.create`).
 * `features/shipping` itself has no create route — a shipment always needs an
 * `order_id`, which only makes sense to pick from the order it belongs to.
 *
 * Every field beyond `order_id` is optional on the backend
 * (`shipping_method_id`, `carrier`, `tracking_number`, `tracking_url` are all
 * `sometimes|nullable`) — the vendor can create a bare shipment now and fill
 * tracking in later from the shipment detail page's "Update tracking" action.
 * No field here carries a required marker for that reason — `order_id`, the
 * one `required` rule, comes from the order this dialog was opened on.
 *
 * The API accepts optional tracking URLs with an HTTP or HTTPS scheme.
 */
@Component({
  selector: 'app-create-shipment-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './create-shipment-dialog.component.html',
})
export class CreateShipmentDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<CreateShipmentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CreateShipmentDialogComponent, boolean>);

  private request?: { fingerprint: string; key: string };

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  /** `carrier`, `tracking_number` and `tracking_url` are all `max:255`. */
  readonly textMaxLength = TEXT_MAX_LENGTH;

  readonly form = this.fb.group({
    shipping_method_id: this.fb.control<number | null>(null),
    carrier: ['', Validators.maxLength(TEXT_MAX_LENGTH)],
    tracking_number: ['', Validators.maxLength(TEXT_MAX_LENGTH)],
    tracking_url: ['', [Validators.maxLength(TEXT_MAX_LENGTH), httpUrlValidator()]],
  });

  error(
    controlName: 'shipping_method_id' | 'carrier' | 'tracking_number' | 'tracking_url',
  ): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: CreateShipmentPayload = {
      order_id: this.data.orderId,
      shipping_method_id: raw.shipping_method_id,
      carrier: raw.carrier.trim() || null,
      tracking_number: raw.tracking_number.trim() || null,
      tracking_url: raw.tracking_url.trim() || null,
    };

    const fingerprint = JSON.stringify(payload);
    if (this.request?.fingerprint !== fingerprint) {
      this.request = { fingerprint, key: crypto.randomUUID() };
    }

    this.api
      .create(payload, { ...formWriteOptions(), headers: { 'Idempotency-Key': this.request.key } })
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
