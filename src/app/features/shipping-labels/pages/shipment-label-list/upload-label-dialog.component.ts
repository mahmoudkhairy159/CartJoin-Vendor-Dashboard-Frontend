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
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';

export interface UploadLabelDialogData {
  shipmentId: number;
}

/**
 * `label` (pdf/zpl/png/jpg/jpeg, max 10MB), `provider_id` (required),
 * `tracking_number` (optional).
 *
 * **`provider_id` is a plain numeric input, not an `entity-select`.** No
 * shipping-providers reference-data lookup exists anywhere in this dashboard
 * yet (`ShippingProvider` is a brand-new module in this phase) — flagged as
 * a gap in the implementation report; wire an `entity-select` here once a
 * `list-dropdown`-shaped providers endpoint and lookup service exist.
 *
 * A `403` here (`VendorLabelPurchaseDisabledException`) is a normal,
 * tenant-controlled policy state — the chosen provider does not allow vendor
 * label purchases on this marketplace — rendered as its own alert, never as
 * the generic forbidden toast (suppressed via `formWriteOptions()`).
 */
/** Laravel's `max:10240` is in KB — `StoreVendorShipmentLabelRequest`. */
const LABEL_MAX_BYTES = 10240 * 1024;
const LABEL_ACCEPT = '.pdf,.zpl,.png,.jpg,.jpeg';
const LABEL_ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
/**
 * `mimes:pdf,zpl,png,jpg,jpeg` and the 10 MB cap, stated before the pick
 * instead of after a 422. Stable const — templates bind class members only
 * (AOT).
 */
const LABEL_HINT_PARAMS = Object.freeze({ formats: 'PDF, ZPL, PNG, JPG', maxSize: '10 MB' });
/** `tracking_number` => `sometimes|nullable|string|max:255`. */
const TRACKING_NUMBER_MAX_LENGTH = 255;

@Component({
  selector: 'app-upload-label-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './upload-label-dialog.component.html',
})
export class UploadLabelDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingLabelsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<UploadLabelDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<UploadLabelDialogComponent, boolean>);

  readonly accept = LABEL_ACCEPT;
  readonly fileHintParams = LABEL_HINT_PARAMS;
  readonly trackingNumberMaxLength = TRACKING_NUMBER_MAX_LENGTH;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly fileError = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly dragging = signal(false);
  /** True on a `VendorLabelPurchaseDisabledException` 403 — dedicated copy, not the generic summary. */
  readonly purchaseDisabled = signal(false);

  readonly form = this.fb.group({
    provider_id: this.fb.control<number | null>(null, Validators.required),
    tracking_number: ['', Validators.maxLength(TRACKING_NUMBER_MAX_LENGTH)],
  });

  error(controlName: 'provider_id' | 'tracking_number'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.select(input.files?.[0] ?? null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.select(event.dataTransfer?.files?.[0] ?? null);
  }

  clearFile(): void {
    this.select(null);
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  submit(): void {
    this.purchaseDisabled.set(false);
    if (this.fileError() || !this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const formData = new FormData();
    formData.append('provider_id', String(raw.provider_id));
    if (raw.tracking_number.trim()) {
      formData.append('tracking_number', raw.tracking_number.trim());
    }
    const file = this.selectedFile();
    if (file) {
      formData.append('label', file);
    }

    this.api
      .create(this.data.shipmentId, formData, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.dialogRef.close(true);
        },
        error: (error: ApiError) => {
          if (error.statusCode === 403) {
            this.submitState.finish();
            this.purchaseDisabled.set(true);
            return;
          }
          this.handleFailure(error);
        },
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }

  /**
   * `label` is the file field's name on the wire and has no form control to
   * receive an `api` error, so a server-rejected file (a mime or size the
   * browser check let through) landed in the form-level summary, pointing at
   * nothing. Lift it out of the 422 and render it under the dropzone instead;
   * everything else (`provider_id`, `tracking_number`, a 5xx, an offline
   * failure) goes through the normal path.
   */
  private handleFailure(error: ApiError): void {
    const labelMessage = error.statusCode === 422 ? error.errors?.['label']?.[0] : undefined;

    if (labelMessage === undefined) {
      this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      return;
    }

    this.fileError.set(labelMessage);

    // `label` is handed to the dropzone, so it is stripped before delegating:
    // left in, it has no control to map onto, lands in `unmapped`, and is
    // echoed a second time in the form-level summary.
    const { label: _label, ...rest } = error.errors ?? {};
    this.submitState.fail(
      { ...error, errors: rest },
      {
        form: this.form,
        // Every remaining key does have a control, so a summary would only
        // repeat them; if `rest` is empty the file error is the whole story.
        validationSummary: Object.keys(rest).length ? 'validation.summary' : undefined,
        defaultMessage: 'errors.generic',
      },
    );
  }

  private select(file: File | null): void {
    this.selectedFile.set(file);
    this.fileError.set(validateLabelFile(file));
  }
}

function validateLabelFile(file: File | null): string | null {
  if (!file) {
    return null;
  }
  const isZpl = file.name.toLowerCase().endsWith('.zpl');
  if (!isZpl && !LABEL_ALLOWED_TYPES.includes(file.type)) {
    return 'shippingLabels.form.errors.invalidType';
  }
  if (file.size > LABEL_MAX_BYTES) {
    return 'shippingLabels.form.errors.tooLarge';
  }
  return null;
}
