import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { DocumentUploadDialogComponent } from './document-upload-dialog.component';

describe('DocumentUploadDialogComponent', () => {
  let fixture: ComponentFixture<DocumentUploadDialogComponent>;
  let component: DocumentUploadDialogComponent;
  let api: { store: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    api = { store: vi.fn((): Observable<unknown> => of(undefined)) };
    dialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [DocumentUploadDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorDocumentsApiService, useFactory: () => api },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DocumentUploadDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('states the accepted formats and the size cap before anything is chosen', () => {
    const hint = root().querySelector('[data-testid="document-file-hint"]');

    expect(hint).not.toBeNull();
    expect(component.fileHintParams).toEqual({ formats: 'PDF, JPG, PNG, WebP', maxSize: '15 MB' });
    expect(
      root().querySelector('[data-testid="document-file-input"]')?.getAttribute('aria-describedby'),
    ).toContain('document-file-hint');
  });

  it('echoes the chosen filename back', () => {
    component.onFileChange(changeEvent(file('trade-license.pdf', 'application/pdf', 1024)));
    fixture.detectChanges();

    expect(root().querySelector('[data-testid="document-file-selected"]')?.textContent).toContain(
      'trade-license.pdf',
    );
  });

  it('rejects an oversized file client-side, before any request', () => {
    component.onFileChange(
      changeEvent(file('scan.pdf', 'application/pdf', 15000 * 1024 + 1)),
    );
    component.submit();

    expect(component.fileError()).toBe('vendorProfile.documents.form.errors.tooLarge');
    expect(api.store).not.toHaveBeenCalled();
  });

  it('rejects a disallowed type client-side, before any request', () => {
    component.onFileChange(changeEvent(file('sheet.xlsx', 'application/vnd.ms-excel', 1024)));
    component.submit();

    expect(component.fileError()).toBe('vendorProfile.documents.form.errors.invalidType');
    expect(api.store).not.toHaveBeenCalled();
  });

  it('renders the form-level failure as an alert, not as a field error', () => {
    api.store = vi.fn(
      (): Observable<never> =>
        throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    );
    component.form.controls.type.setValue(1);
    component.onFileChange(changeEvent(file('trade-license.pdf', 'application/pdf', 1024)));
    component.submit();
    fixture.detectChanges();

    const summary = root().querySelector('[data-testid="document-form__summary"]');
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
    expect(summary?.querySelector('.app-alert--danger')).not.toBeNull();
  });

  /**
   * `path` is the file field's name on the wire and has no form control, so a
   * server-rejected file used to land in the form-level summary — pointing at
   * nothing. It belongs under the dropzone, beside the file it is about.
   */
  it('puts a rejected `path` under the file field, not in the summary', () => {
    api.store = vi.fn(
      (): Observable<never> =>
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'Validation Error, Please check your input',
              errors: { path: ['The path must be a file of type: pdf, jpg, jpeg, png, webp.'] },
            }) as ApiError,
        ),
    );
    component.form.controls.type.setValue(1);
    component.onFileChange(changeEvent(file('licence.pdf', 'application/pdf', 1024)));
    component.submit();
    fixture.detectChanges();

    expect(component.fileError()).toBe(
      'The path must be a file of type: pdf, jpg, jpeg, png, webp.',
    );
    expect(component.formError()).toBeNull();
    expect(root().querySelector('#document-file-error')?.textContent).toContain(
      'must be a file of type',
    );
  });

  it('keeps a `type` error on its own field while the file error stands', () => {
    api.store = vi.fn(
      (): Observable<never> =>
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'Validation Error, Please check your input',
              errors: {
                path: ['Too large.'],
                type: ['The selected type is invalid.'],
              },
            }) as ApiError,
        ),
    );
    component.form.controls.type.setValue(1);
    component.onFileChange(changeEvent(file('licence.pdf', 'application/pdf', 1024)));
    component.submit();

    expect(component.fileError()).toBe('Too large.');
    expect(component.form.controls.type.getError('api')).toBe('The selected type is invalid.');
  });

  it('clears the chosen file on request', () => {
    component.onFileChange(changeEvent(file('licence.pdf', 'application/pdf', 1024)));
    expect(component.selectedFile()).not.toBeNull();

    component.clearFile();

    expect(component.selectedFile()).toBeNull();
    expect(component.fileError()).toBeNull();
  });

  it('offers a drop target rather than a bare file input', () => {
    expect(root().querySelector('.app-dialog__drop')).not.toBeNull();
    expect(root().querySelector('.app-dialog__file-input')).not.toBeNull();
  });

  it('drives the upload button through app-action-button so it carries a loading state', () => {
    const save = root().querySelector('[data-testid="document-form-save"]');

    expect(save?.closest('app-action-button')).not.toBeNull();
  });
});

function file(name: string, type: string, size: number): File {
  const created = new File(['x'], name, { type });
  Object.defineProperty(created, 'size', { value: size });
  return created;
}

function changeEvent(chosen: File): Event {
  const input = document.createElement('input');
  Object.defineProperty(input, 'files', { value: [chosen] });
  return { target: input } as unknown as Event;
}
