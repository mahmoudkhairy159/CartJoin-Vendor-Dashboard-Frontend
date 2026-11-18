import { of } from 'rxjs';
import { ShipmentLabelProvider } from '../../models/shipment-label.model';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';
import { UploadLabelDialogComponent } from './upload-label-dialog.component';

describe('UploadLabelDialogComponent', () => {
  const api = {
    create: vi.fn(),
    providers: vi.fn((_shipmentId: number) => of([] as ShipmentLabelProvider[])),
  };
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
    api.providers.mockReturnValue(of([]));
    dialogRef.close.mockReset();
  });

  it('uses the shipment provider feed and creates a test label without an upload', async () => {
    const fixture = await build();
    api.providers.mockReturnValue(
      of([{ id: 7, name: 'Test carrier', code: 'test', label_mode: 'test', is_test: true }]),
    );
    api.create.mockReturnValue(of({ id: 55, is_test: true }));
    fixture.componentInstance.providerSource({ per_page: 15 }).subscribe();
    fixture.componentInstance.form.patchValue({ provider_id: 7 });
    fixture.componentInstance.submit();
    expect(api.providers).toHaveBeenCalledWith(41);
    const body = api.create.mock.calls[0]?.[1] as FormData;
    expect(body.has('label')).toBe(false);
    expect(body.get('provider_id')).toBe('7');
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('requires an upload for a manual provider', async () => {
    const fixture = await build();
    fixture.componentInstance.form.patchValue({ provider_id: 8 });
    fixture.componentInstance.submit();
    expect(api.create).not.toHaveBeenCalled();
    expect(fixture.componentInstance.fileError()).toBe('shippingLabels.test.fileRequired');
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
