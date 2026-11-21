import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import { VendorPayoutAccount } from '../../models/vendor-payout-account.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import {
  PayoutAccountFormDialogComponent,
  PayoutAccountFormDialogData,
} from './payout-account-form-dialog.component';

describe('PayoutAccountFormDialogComponent', () => {
  let fixture: ComponentFixture<PayoutAccountFormDialogComponent>;
  let component: PayoutAccountFormDialogComponent;
  let api: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  const verifiedAccount = (): VendorPayoutAccount => ({
    id: 7,
    vendor_id: 2,
    tenant_id: 1,
    provider: 'Stripe',
    external_account_reference: 'EG93-1234-5678-9012',
    is_verified: true,
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:00+00:00',
  });

  const build = async (data: PayoutAccountFormDialogData = { account: null }): Promise<void> => {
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
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PayoutAccountFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  /**
   * Confirms the generic confirm dialog rendered in the CDK overlay. The
   * fixture's own markup also lives in document.body and carries a `tagus`
   * save button, so every query MUST scope to the overlay container.
   */
  const overlay = (): HTMLElement => {
    const container = document.body.querySelector('.cdk-overlay-container');
    expect(container).not.toBeNull();
    return container as HTMLElement;
  };

  const confirmDialog = (): void => {
    const button = overlay().querySelector<HTMLElement>('.mat-mdc-dialog-actions button.tagus');
    expect(button).not.toBeNull();
    button!.click();
  };

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
  });

  it('renders the form-level failure as an alert, not as a field error', async () => {
    await build();
    api.create = vi.fn((): Observable<never> =>
      throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    );
    component.form.setValue({ provider: 'Stripe', external_account_reference: 'acct_1' });
    component.submit();
    fixture.detectChanges();

    const summary = fixture.nativeElement as HTMLElement;
    const alert = summary.querySelector('[data-testid="payout-account-form__summary"]');
    expect(alert?.tagName.toLowerCase()).toBe('app-alert');
    expect(alert?.classList.contains('app-field-error')).toBe(false);
    expect(alert?.querySelector('.app-alert--danger')).not.toBeNull();
  });

  it('also renders the client-side validation summary as an alert', async () => {
    await build();
    component.submit();
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="payout-account-form__summary"]',
      )?.textContent,
    ).toContain('validation.summary');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('drives the save button through app-action-button so it carries a loading state', async () => {
    await build();
    const save = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="payout-account-form-save"]',
    );

    expect(save?.closest('app-action-button')).not.toBeNull();
  });

  // The full bank reference is PII: the edit form must not echo it back.
  it('starts the reference field blank on edit and shows only the masked tail', async () => {
    await build({ account: verifiedAccount() });
    const host = fixture.nativeElement as HTMLElement;

    expect(component.form.controls.external_account_reference.value).toBe('');
    const masked = host.querySelector('[data-testid="payout-account-masked-reference"]');
    expect(masked?.textContent).toContain('•••• 9012');
    expect(host.textContent).not.toContain('EG93-1234-5678-9012');
  });

  // Provider-only edits still reset verification server-side, so a verified
  // account always confirms first — and the reference key stays out of the
  // payload when the vendor did not re-enter one.
  it('keeps the stored reference (omits the key) when the vendor edits only the provider', async () => {
    await build({ account: verifiedAccount() });
    component.form.controls.provider.setValue('Paymob');

    component.submit();
    fixture.detectChanges();
    expect(api.update).not.toHaveBeenCalled();

    confirmDialog();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith(7, { provider: 'Paymob' });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  // Editing anything on a verified destination resets verification
  // server-side — the save must be confirmed first, with that consequence
  // spelled out.
  it('confirms before a save that would un-verify the account', async () => {
    await build({ account: verifiedAccount() });
    component.form.controls.external_account_reference.setValue('GB29-0000-9999');
    component.submit();
    fixture.detectChanges();

    // Nothing is sent until the vendor confirms.
    expect(api.update).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();

    confirmDialog();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith(7, {
      provider: 'Stripe',
      external_account_reference: 'GB29-0000-9999',
    });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('saves an unverified edit without the confirmation step', async () => {
    await build({ account: { ...verifiedAccount(), is_verified: false } });
    component.form.controls.provider.setValue('Paymob');

    component.submit();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith(7, { provider: 'Paymob' });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
    // No confirm dialog ever opened (the overlay container itself may not
    // exist when no dialog was created this run).
    expect(
      document.body.querySelector('.cdk-overlay-container .mat-mdc-dialog-actions'),
    ).toBeNull();
  });

  it('trims the pair before sending, so a padded reference is not stored padded', async () => {
    await build();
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
  it('translates the duplicate-account 422, which carries no field errors', async () => {
    await build();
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

  it('still maps a real 422 onto the field it names', async () => {
    await build();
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

  it('warns when an existing verified reference will change', async () => {
    await build({ account: verifiedAccount() });
    expect(component.willResetVerification()).toBe(false);

    component.form.controls.external_account_reference.setValue('new-reference');
    fixture.detectChanges();

    expect(component.willResetVerification()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="payout-account-verification-reset"]'),
    ).not.toBeNull();
  });

  it('keeps the verification warning hidden for surrounding provider whitespace', async () => {
    await build({ account: verifiedAccount() });
    component.form.controls.provider.setValue('  Stripe  ');
    expect(component.willResetVerification()).toBe(false);
  });
});
