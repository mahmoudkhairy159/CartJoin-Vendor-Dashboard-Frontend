import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorAddress, VendorAddressPayload } from '../../models/vendor-address.model';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';
import { provideGeoLookupStub } from '../../../../../testing/reference-data.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AddressFormDialogComponent } from './address-form-dialog.component';

describe('AddressFormDialogComponent', () => {
  let fixture: ComponentFixture<AddressFormDialogComponent>;
  let component: AddressFormDialogComponent;
  let api: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };

  const mount = async (address: VendorAddress | null): Promise<void> => {
    TestBed.resetTestingModule();
    api = {
      create: vi.fn((): Observable<unknown> => of(undefined)),
      update: vi.fn((): Observable<unknown> => of(undefined)),
    };
    dialogRef = { close: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [AddressFormDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        // The cascade resolves its options through `GeoLookupService`, which
        // reaches HttpClient; without the double this spec would issue live
        // country/state/city requests.
        provideGeoLookupStub(),
        { provide: VendorAddressesApiService, useFactory: () => api },
        { provide: MAT_DIALOG_DATA, useValue: { address } },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AddressFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the geography cascade instead of raw numeric id inputs', async () => {
    await mount(null);

    expect(root().querySelector('[data-testid="geo-cascade-country"]')).not.toBeNull();
    expect(root().querySelector('[data-testid="geo-cascade-state"]')).not.toBeNull();
    expect(root().querySelector('[data-testid="geo-cascade-city"]')).not.toBeNull();
    // The three ids were typed by hand before; nothing may ask for one again.
    expect(root().querySelector('#address-country')).toBeNull();
    expect(root().querySelector('#address-state')).toBeNull();
    expect(root().querySelector('#address-city')).toBeNull();
    expect(root().querySelector('input[type="number"]')).toBeNull();
  });

  it('binds the cascade to the three form controls and submits their ids', async () => {
    await mount(null);

    // The cascade owns the enablement of the child levels, so a value must be
    // written top-down exactly as a pick through the picker would.
    component.form.controls.country_id.setValue(10);
    component.form.controls.state_id.setValue(20);
    component.form.controls.city_id.setValue(30);
    component.form.controls.line1.setValue('12 Market Street');
    fixture.detectChanges();

    component.submit();

    expect(api.create).toHaveBeenCalledTimes(1);
    const payload = api.create.mock.calls[0]?.[0] as VendorAddressPayload;
    expect(payload.country_id).toBe(10);
    expect(payload.state_id).toBe(20);
    expect(payload.city_id).toBe(30);
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('seeds an existing address into the cascade without clearing its children', async () => {
    await mount(address({ country_id: 1, state_id: 2, city_id: 3 }));

    expect(component.form.controls.country_id.value).toBe(1);
    expect(component.form.controls.state_id.value).toBe(2);
    expect(component.form.controls.city_id.value).toBe(3);

    component.submit();

    const payload = api.update.mock.calls[0]?.[1] as VendorAddressPayload;
    expect(payload).toMatchObject({ country_id: 1, state_id: 2, city_id: 3 });
  });

  it('renders the form-level failure as an alert, not as a field error', async () => {
    await mount(null);
    api.update = vi.fn();
    api.create = vi.fn(
      (): Observable<never> =>
        throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    );

    // Filled in so the request is actually issued — an all-blank address is
    // refused client-side now, which would never reach `create`.
    component.form.controls.line1.setValue('12 Market Street');
    component.submit();
    fixture.detectChanges();

    const summary = root().querySelector('[data-testid="address-form__summary"]');
    expect(summary).not.toBeNull();
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
    expect(summary?.classList.contains('app-field-error')).toBe(false);
    expect(summary?.querySelector('.app-alert--danger')).not.toBeNull();
  });

  /**
   * Both requests make all eight fields `nullable`, so the backend will
   * persist a row of nulls. Nothing wants that row, and it cannot be told
   * apart from its neighbours in the table.
   */
  it('refuses an address in which nothing was filled in', async () => {
    await mount(null);

    component.submit();
    fixture.detectChanges();

    expect(api.create).not.toHaveBeenCalled();
    expect(component.form.hasError('emptyAddress')).toBe(true);
    // Not the generic `validation.summary` — nothing on this form is required,
    // so "some required details are missing" would be untrue.
    expect(component.formError()).toBe('vendorProfile.addresses.form.errors.empty');
    expect(root().querySelector('[data-testid="address-form__summary"]')?.textContent).toContain(
      'vendorProfile.addresses.form.errors.empty',
    );
  });

  it('accepts an address carrying any single detail', async () => {
    await mount(null);

    component.form.controls.postal_code.setValue('11511');
    component.submit();

    expect(component.form.hasError('emptyAddress')).toBe(false);
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  /** `type` alone describes nothing — a bare "Warehouse" with no location. */
  it('does not count a type on its own as a filled-in address', async () => {
    await mount(null);

    component.form.controls.type.setValue(2);
    component.submit();

    expect(api.create).not.toHaveBeenCalled();
    expect(component.form.hasError('emptyAddress')).toBe(true);
  });

  it('does not count whitespace as a filled-in address', async () => {
    await mount(null);

    component.form.controls.line1.setValue('   ');
    component.submit();

    expect(api.create).not.toHaveBeenCalled();
    expect(component.form.hasError('emptyAddress')).toBe(true);
  });

  it('marks no field as required, because the backend requires none', async () => {
    await mount(null);

    expect(root().querySelectorAll('label span').length).toBe(0);
  });

  it('drives the save button through app-action-button so it cannot be double-submitted', async () => {
    await mount(null);
    const save = root().querySelector('[data-testid="address-form-save"]');

    expect(save).not.toBeNull();
    expect(save?.tagName.toLowerCase()).toBe('button');
    expect(save?.closest('app-action-button')).not.toBeNull();
  });
});

function address(overrides: Partial<VendorAddress> = {}): VendorAddress {
  return {
    id: 7,
    vendor_id: 1,
    type: 1,
    country_id: null,
    state_id: null,
    city_id: null,
    line1: 'Line 1',
    line2: null,
    postal_code: null,
    phone: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}
