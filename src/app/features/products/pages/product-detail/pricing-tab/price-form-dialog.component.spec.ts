import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../../../testing/translate.stub';
import { ProductPricesApiService } from '../../../services/product-prices-api.service';
import { PriceFormDialogComponent } from './price-form-dialog.component';

describe('PriceFormDialogComponent', () => {
  const api = { create: vi.fn(), update: vi.fn() };
  const dialogRef = { close: vi.fn() };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PriceFormDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ProductPricesApiService, useValue: api },
          { provide: MatDialogRef, useValue: dialogRef },
          {
            provide: MAT_DIALOG_DATA,
            useValue: {
              price: null,
              variants: [
                {
                  id: 5,
                  sku: 'SKU-5',
                  name: 'Small',
                  price: 10,
                  compare_at_price: null,
                  is_active: true,
                  sort_order: 1,
                },
              ],
              defaultVariantId: 5,
            },
          },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(PriceFormDialogComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.create.mockReset();
    api.update.mockReset();
    dialogRef.close.mockReset();
  });

  // A9: the form-LEVEL summary shared the FIELD error class with the real
  // field errors right below it, so the two read as the same severity.
  it('renders the form-level failure as an app-alert, keeping its testid', async () => {
    const fixture = await build();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector(
      '[data-testid="product-price-form__summary"]',
    );
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
  });
});
