import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';

import { FinanceStatementApi } from '@core/api/finance-statement-api.service';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementExportDialogComponent } from './settlement-export-dialog.component';

describe('SettlementExportDialogComponent', () => {
  it('requires a currency and a forward date range before starting a commission statement', async () => {
    const source = vi.fn(() => ({
      lastRequested: signal(null),
      start: () => of(undefined),
      status: () => of(undefined),
      download: () => of(new Blob()),
    }));
    await TestBed.configureTestingModule({
      imports: [SettlementExportDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: FinanceStatementApi, useValue: { source } },
        { provide: CurrenciesApiService, useValue: { dropdown: () => of(undefined) } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: 'commissions' },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettlementExportDialogComponent);
    fixture.detectChanges();
    const button = fixture.debugElement.query(
      By.directive(ExportButtonComponent),
    ).componentInstance;
    expect(button.startDisabled()).toBe(true);

    const form = fixture.componentInstance.form;
    form.setValue({ currency_id: 3, from: '2026-10-05', to: '2026-10-05' });
    fixture.detectChanges();
    expect(button.startDisabled()).toBe(true);

    form.controls.to.setValue('2026-10-06');
    fixture.detectChanges();
    expect(button.startDisabled()).toBe(false);
    expect(button.fileExtension()).toBe('csv');
    expect(source).toHaveBeenCalledWith('commissions', expect.any(Function), expect.anything());
  });
});
