import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { throwError } from 'rxjs';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingApiService } from '../../../shipping/services/shipping-api.service';
import { CreateShipmentDialogComponent } from './create-shipment-dialog.component';

describe('CreateShipmentDialogComponent', () => {
  const api = { create: vi.fn() };
  const dialogRef = { close: vi.fn() };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CreateShipmentDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ShippingApiService, useValue: api },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: MAT_DIALOG_DATA, useValue: { orderId: 3 } },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(CreateShipmentDialogComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.create.mockReset();
    dialogRef.close.mockReset();
  });

  // A9: a form-LEVEL failure used the FIELD error class, so it rendered at
  // field-error size with none of the banner treatment it needs.
  it('renders the form-level failure as an app-alert, keeping its testid', async () => {
    const fixture = await build();
    api.create.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    fixture.componentInstance.submit();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector(
      '[data-testid="create-shipment-form__summary"]',
    );
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
    expect(fixture.nativeElement.querySelector('p.app-field-error[role="alert"]')).toBeNull();
  });
});
