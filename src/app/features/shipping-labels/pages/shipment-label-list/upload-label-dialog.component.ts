import { computed,  ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
import { AlertComponent } from '@shared/components/alert/alert.component';
import { FileDropZoneComponent } from '@shared/components/file-drop-zone/file-drop-zone.component';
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
const LABEL_MAX_BYTES = 10 * 1024 * 1024;
const LABEL_ACCEPT = '.pdf,.zpl,.png,.jpg,.jpeg';
const LABEL_ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];

@Component({
  selector: 'app-upload-label-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    FileDropZoneComponent,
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
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly fileError = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);

  /** Drop-zone render model: file name chip (labels are PDFs, no thumbnail). */
  readonly labelPreview = computed(() => {
    const file = this.selectedFile();
    return file ? [{ url: '', name: file.name }] : [];
  });

  onFileDropped(files: File[]): void {
    const file = files[0] ?? null;
    this.fileError.set(validateLabelFile(file));
    this.selectedFile.set(file);
  }
  /** True on a `VendorLabelPurchaseDisabledException` 403 — dedicated copy, not the generic summary. */
  readonly purchaseDisabled = signal(false);

  readonly form = this.fb.group({
    provider_id: this.fb.control<number | null>(null, Validators.required),
    tracking_number: ['', Validators.maxLength(255)],
  });

  error(controlName: 'provider_id' | 'tracking_number'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.fileError.set(validateLabelFile(file));
    this.selectedFile.set(file);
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
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  close(): void {
    this.dialogRef.close(false);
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
