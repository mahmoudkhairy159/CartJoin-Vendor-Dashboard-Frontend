import {
  computed,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { FileDropZoneComponent } from '@shared/components/file-drop-zone/file-drop-zone.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { map } from 'rxjs';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ShipmentLabelProvider } from '../../models/shipment-label.model';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';

export interface UploadLabelDialogData {
  shipmentId: number;
}

/**
 * `label` (pdf/zpl/png/jpg/jpeg, max 10MB), `provider_id` (required),
 * `tracking_number` (optional).
 *
 * Provider choices come from the owned shipment's eligible-provider endpoint.
 * Generated test labels need no upload; manual providers require a real file.
 *
 * A `403` here (`VendorLabelPurchaseDisabledException`) is a normal,
 * tenant-controlled policy state — the chosen provider does not allow vendor
 * label purchases on this marketplace — rendered as its own alert, never as
 * the generic forbidden toast (suppressed via `formWriteOptions()`).
 */
const LABEL_MAX_BYTES = 10 * 1024 * 1024;
const LABEL_ACCEPT = '.pdf,.zpl,.png,.jpg,.jpeg';
const LABEL_HINT_PARAMS = Object.freeze({ formats: 'PDF, ZPL, PNG, JPG', maxSize: '10 MB' });
const LABEL_ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];

@Component({
  selector: 'app-upload-label-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    EntitySelectComponent,
    TranslatePipe,
    AlertComponent,
    FileDropZoneComponent,
    ActionButtonComponent,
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
  readonly fileClearToken = signal(0);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly fileError = signal<string | null>(null);
  readonly providerChoices = signal<ShipmentLabelProvider[]>([]);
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

  readonly providerSource: EntitySelectSource = (query) =>
    this.api.providers(this.data.shipmentId).pipe(
      map((providers) => {
        this.providerChoices.set(providers ?? []);
        const items = (providers ?? []).filter((provider) =>
          provider.name.toLowerCase().includes((query.search ?? '').toLowerCase()),
        );
        return {
          items,
          pagination: {
            total: items.length,
            per_page: items.length || 15,
            current_page: 1,
            last_page: 1,
            from: items.length ? 1 : null,
            to: items.length || null,
          },
        };
      }),
    );
  private readonly selectedProviderId = toSignal(this.form.controls.provider_id.valueChanges, {
    initialValue: null,
  });
  readonly selectedProvider = computed(() =>
    this.providerChoices().find((provider) => provider.id === this.selectedProviderId()),
  );
  readonly generatesLabel = computed(() =>
    ['test', 'carrier'].includes(this.selectedProvider()?.label_mode ?? 'manual'),
  );

  error(controlName: 'provider_id' | 'tracking_number'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  removeFile(): void {
    this.onFileDropped([]);
    this.fileClearToken.update((token) => token + 1);
  }

  submit(): void {
    this.purchaseDisabled.set(false);
    if (!this.generatesLabel() && !this.selectedFile() && this.form.valid) {
      this.fileError.set('shippingLabels.test.fileRequired');
      return;
    }
    if ((!this.generatesLabel() && this.fileError()) || !this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const formData = new FormData();
    formData.append('provider_id', String(raw.provider_id));
    if (raw.tracking_number.trim()) {
      formData.append('tracking_number', raw.tracking_number.trim());
    }
    const file = this.selectedFile();
    if (file && !this.generatesLabel()) {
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

  private handleFailure(error: ApiError): void {
    const labelMessage = error.statusCode === 422 ? error.errors?.['label']?.[0] : undefined;
    if (labelMessage === undefined) {
      this.submitState.fail(error, { form: this.form });
      return;
    }

    this.fileError.set(labelMessage);
    const { label: _label, ...otherErrors } = error.errors ?? {};
    if (!Object.keys(otherErrors).length) {
      this.submitState.finish();
      return;
    }
    this.submitState.fail({ ...error, errors: otherErrors }, { form: this.form });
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
