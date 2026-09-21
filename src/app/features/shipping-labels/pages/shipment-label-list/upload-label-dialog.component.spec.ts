import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';
import { UploadLabelDialogComponent } from './upload-label-dialog.component';

describe('UploadLabelDialogComponent', () => {
  const api = { create: vi.fn() };
  const dialogRef = { close: vi.fn() };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [UploadLabelDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ShippingLabelsApiService, useValue: api },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: MAT_DIALOG_DATA, useValue: { shipmentId: 41 } },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(UploadLabelDialogComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.create.mockReset();
    dialogRef.close.mockReset();
  });

  // A9: the form-LEVEL summary sat under the FIELD error class, next to a
  // `purchaseDisabled` branch that was already an app-alert — two treatments
  // for two messages in the same slot.
  it('renders the form-level failure as an app-alert, keeping its testid', async () => {
    const fixture = await build();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('[data-testid="label-form__summary"]');
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
  });
});
