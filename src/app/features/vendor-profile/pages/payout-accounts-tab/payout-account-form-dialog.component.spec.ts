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

  it('trims the pair before sending, so a padded reference is not stored padded', () => {
    component.form.setValue({
      provider: '  Stripe  ',
      external_account_reference: '  acct_1  ',
    });
    component.submit();

    expect(api.create).toHaveBeenCalledWith({
      provider: 'Stripe',
      external_account_reference: 'acct_1',
    });
  });

  /**
   * `DuplicatePayoutAccountException` is rendered as `errorResponse([], msg, 422)`
   * — a 422 with a `message` and **no `errors` object**. The generic 422 path
   * maps nothing and would echo raw backend English, so the dialog names it.
   */
  it('translates the duplicate-account 422, which carries no field errors', () => {
    api.create = vi.fn(
      (): Observable<never> =>
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'A payout account already exists for this vendor and tenant.',
            }) as ApiError,
        ),
    );
    component.form.setValue({ provider: 'Stripe', external_account_reference: 'acct_1' });
    component.submit();

    expect(component.formError()).toBe('vendorProfile.payoutAccounts.form.errors.duplicate');
  });

  it('still maps a real 422 onto the field it names', () => {
    api.create = vi.fn(
      (): Observable<never> =>
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'Validation Error, Please check your input',
              errors: { provider: ['The provider field is required.'] },
            }) as ApiError,
        ),
    );
    component.form.setValue({ provider: 'Stripe', external_account_reference: 'acct_1' });
    component.submit();

    expect(component.form.controls.provider.getError('api')).toBe(
      'The provider field is required.',
    );
  });

  describe('editing a verified account', () => {
    const verified = {
      id: 7,
      vendor_id: 1,
      tenant_id: 1,
      provider: 'Stripe',
      external_account_reference: 'acct_12345678',
      is_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };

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
          { provide: MAT_DIALOG_DATA, useValue: { account: verified } },
          { provide: MatDialogRef, useValue: dialogRef },
        ],
      }).compileComponents();

      fixture = TestBed.createComponent(PayoutAccountFormDialogComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('seeds the full, unmasked reference the `show` response carries', () => {
      expect(component.form.controls.external_account_reference.value).toBe('acct_12345678');
    });

    it('stays quiet while the destination is unchanged', () => {
      expect(component.willResetVerification()).toBe(false);
      expect(
        root().querySelector('[data-testid="payout-account-verification-reset"]'),
      ).toBeNull();
    });

    /**
     * `VendorPayoutAccountService::updateForVendor` force-sets `is_verified`
     * to false whenever provider or reference changes, and answers a
     * message-only envelope — so the reset is invisible after the fact.
     */
    it('warns before a save that would send the account back for verification', () => {
      component.form.controls.external_account_reference.setValue('acct_87654321');
      fixture.detectChanges();

      expect(component.willResetVerification()).toBe(true);
      expect(
        root().querySelector('[data-testid="payout-account-verification-reset"]'),
      ).not.toBeNull();
    });

    it('does not warn over whitespace alone', () => {
      component.form.controls.provider.setValue('  Stripe  ');
      fixture.detectChanges();

      expect(component.willResetVerification()).toBe(false);
    });
  });
});
