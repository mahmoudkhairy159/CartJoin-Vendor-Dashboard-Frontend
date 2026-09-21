import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutAccountFormDialogComponent } from './payout-account-form-dialog.component';

describe('PayoutAccountFormDialogComponent', () => {
  let fixture: ComponentFixture<PayoutAccountFormDialogComponent>;
  let component: PayoutAccountFormDialogComponent;
  let api: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    api = {
      create: vi.fn((): Observable<unknown> => of(undefined)),
      update: vi.fn((): Observable<unknown> => of(undefined)),
    };
    dialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PayoutAccountFormDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorPayoutAccountsApiService, useFactory: () => api },
        { provide: MAT_DIALOG_DATA, useValue: { account: null } },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PayoutAccountFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the form-level failure as an alert, not as a field error', () => {
    api.create = vi.fn(
      (): Observable<never> =>
        throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    );
    component.form.setValue({ provider: 'Stripe', external_account_reference: 'acct_1' });
    component.submit();
    fixture.detectChanges();

    const summary = root().querySelector('[data-testid="payout-account-form__summary"]');
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
    expect(summary?.classList.contains('app-field-error')).toBe(false);
    expect(summary?.querySelector('.app-alert--danger')).not.toBeNull();
  });

  it('also renders the client-side validation summary as an alert', () => {
    component.submit();
    fixture.detectChanges();

    expect(root().querySelector('[data-testid="payout-account-form__summary"]')?.textContent).toContain(
      'validation.summary',
    );
    expect(api.create).not.toHaveBeenCalled();
  });

  it('drives the save button through app-action-button so it carries a loading state', () => {
    const save = root().querySelector('[data-testid="payout-account-form-save"]');

    expect(save?.closest('app-action-button')).not.toBeNull();
  });
});
