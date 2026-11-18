import { fieldError } from '@shared/forms/form-errors';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { FileDropZoneComponent } from '@shared/components/file-drop-zone/file-drop-zone.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { VendorDocumentType } from '../../models/vendor-document.model';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';

const DOCUMENT_TYPES: readonly { value: VendorDocumentType; labelKey: string }[] = [
  { value: 1, labelKey: 'vendorProfile.documents.types.tradeLicense' },
  { value: 2, labelKey: 'vendorProfile.documents.types.taxCertificate' },
  { value: 3, labelKey: 'vendorProfile.documents.types.bankStatement' },
  { value: 4, labelKey: 'vendorProfile.documents.types.identityDocument' },
  { value: 5, labelKey: 'vendorProfile.documents.types.other' },
];

/** `pdf,jpg,jpeg,png,webp`, Laravel's `max:15000` KB — `StoreVendorDocumentRequest`. */
const DOCUMENT_MAX_BYTES = 15000 * 1024;
const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp';
const DOCUMENT_HINT_PARAMS = Object.freeze({ formats: 'PDF, JPG, PNG, WebP', maxSize: '15 MB' });

/**
 * Upload-only dialog — there is no edit/delete on the backend
 * (`VendorDocumentController` declares only `index`/`store`/`show`), so this
 * is the sole way to add a document; correcting a mistake means uploading a
 * new one, not editing the old row.
 */
@Component({
  selector: 'app-document-upload-dialog',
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
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    FileDropZoneComponent,
    DateFieldComponent,
  ],
  templateUrl: './document-upload-dialog.component.html',
})
export class DocumentUploadDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorDocumentsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly dialogRef = inject(MatDialogRef<DocumentUploadDialogComponent, boolean>);

  readonly documentTypes = DOCUMENT_TYPES;
  readonly accept = DOCUMENT_ACCEPT;
  /**
   * The rules are only enforceable if they are stated: `StoreVendorDocumentRequest`
   * caps the upload at 15 MB and five extensions, and before this the operator
   * only learned that by having a 422 thrown back at them. Stable const —
   * templates bind class members only (AOT).
   */
  readonly fileHintParams = DOCUMENT_HINT_PARAMS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly fileError = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);

  /** Drop-zone render model: no thumbnails for PDFs; show the file name. */
  readonly documentPreview = computed(() => {
    const file = this.selectedFile();
    return file ? [{ url: '', name: file.name }] : [];
  });

  onFileDropped(files: File[]): void {
    const file = files[0] ?? null;
    this.fileError.set(validateDocumentFile(file));
    this.selectedFile.set(file);
  }

  readonly form = this.fb.group({
    expires_on: this.fb.control(''),
    type: this.fb.control<VendorDocumentType | null>(null, Validators.required),
  });

  controlError(name: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[name]);
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.fileError.set(validateDocumentFile(file));
    this.selectedFile.set(file);
  }

  submit(): void {
    const file = this.selectedFile();
    if (!file) {
      this.fileError.set('vendorProfile.documents.form.errors.fileRequired');
    }
    if (this.fileError() || !file || !this.submitState.begin(this.form)) {
      return;
    }

    const formData = new FormData();
    formData.append('type', String(this.form.getRawValue().type));
    formData.append('path', file);
    const expiry = this.form.getRawValue().expires_on;
    if (expiry) formData.append('expires_on', expiry);

    this.api
      .store(formData)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.dialogRef.close(true);
        },
        error: (error: ApiError) =>
          this.submitState.fail(error, {
            form: this.form,
            // `path` (the file field) has no matching control — a rejected
            // file surfaces through the summary rather than a field error.
            defaultMessage: 'errors.generic',
          }),
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}

function validateDocumentFile(file: File | null): string | null {
  if (!file) {
    return null;
  }
  const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return 'vendorProfile.documents.form.errors.invalidType';
  }
  if (file.size > DOCUMENT_MAX_BYTES) {
    return 'vendorProfile.documents.form.errors.tooLarge';
  }
  return null;
}
