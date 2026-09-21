import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SettlementExportDialogComponent } from './settlement-export-dialog.component';

describe('SettlementExportDialogComponent', () => {
  const api = { exportStatement: vi.fn() };
  const currencies = { dropdown: vi.fn() };
  const dialogRef = { close: vi.fn() };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [SettlementExportDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: SettlementsApiService, useValue: api },
          { provide: CurrenciesApiService, useValue: currencies },
          { provide: MatDialogRef, useValue: dialogRef },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(SettlementExportDialogComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.exportStatement.mockReset();
    currencies.dropdown.mockReset();
    currencies.dropdown.mockReturnValue(of({ items: [], meta: null }));
    dialogRef.close.mockReset();
  });

  // A9: a form-LEVEL failure used the FIELD error class, so it rendered at
  // field-error size instead of as a banner above the form.
  it('renders the form-level failure as an app-alert, keeping its testid', async () => {
    const fixture = await build();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector(
      '[data-testid="settlement-export-form__summary"]',
    );
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
  });
});
