import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import {
  provideCurrencyLookupStub,
  provideGeoLookupStub,
} from '../../../../../testing/reference-data.stub';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorAdminFormComponent } from './vendor-admin-form.component';

const EMPTY_PAGE = {
  items: [],
  pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
};

describe('VendorAdminFormComponent', () => {
  const api = { createRecord: vi.fn(), updateRecord: vi.fn(), showRecord: vi.fn() };
  const rolesApi = { listDropdown: vi.fn() };

  const validationError = (errors: Record<string, string[]>): ApiError => ({
    statusCode: 422,
    message: 'The given data was invalid.',
    errors,
  });

  const build = async (): Promise<ComponentFixture<VendorAdminFormComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorAdminFormComponent],
        providers: [
          provideRouter([{ path: 'vendor-staff', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          provideGeoLookupStub(),
          provideCurrencyLookupStub(),
          { provide: VendorAdminsApiService, useValue: api },
          { provide: VendorRolesApiService, useValue: rolesApi },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(VendorAdminFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  /** Fills the client-side-required fields so submit actually reaches the API. */
  const fillRequired = (fixture: ComponentFixture<VendorAdminFormComponent>): void => {
    fixture.componentInstance.form.patchValue({
      name: 'Amal Farouk',
      email: 'amal@example.test',
      phone: '+201001001001',
      password: 'Sup3rSecret!',
      password_confirmation: 'Sup3rSecret!',
    });
  };

  const submitWith = async (
    errors: Record<string, string[]>,
  ): Promise<ComponentFixture<VendorAdminFormComponent>> => {
    const fixture = await build();
    fillRequired(fixture);
    api.createRecord.mockReturnValue(throwError(() => validationError(errors)));

    fixture.componentInstance.submit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.createRecord.mockReset();
    api.updateRecord.mockReset();
    api.showRecord.mockReset();
    rolesApi.listDropdown.mockReset();
    rolesApi.listDropdown.mockReturnValue(of(EMPTY_PAGE));
  });

  // `error()` used to cover only name/email/password/password_confirmation, so
  // a 422 on a profile or address field was mapped onto the control and then
  // rendered nowhere at all.
  it.each([
    ['profile.nationality', 'staff-nationality'],
    ['profile.national_id', 'staff-national-id'],
    ['profile.date_of_birth', 'staff-dob'],
    ['profile.bio', 'staff-bio'],
    ['address.label', 'staff-address-label'],
    ['address.phone', 'staff-address-phone'],
    ['address.postal_code', 'staff-postal-code'],
    ['address.address', 'staff-address-line'],
  ])('renders the mapped 422 message for %s', async (field, testId) => {
    const fixture = await submitWith({ [field]: ['That value is not allowed.'] });
    const host: HTMLElement = fixture.nativeElement;

    const error = host.querySelector(`#${testId}-error`);
    expect(error?.textContent).toContain('That value is not allowed.');
    expect(error?.getAttribute('role')).toBe('alert');

    const control = host.querySelector(`[data-testid="${testId}"]`);
    expect(control?.getAttribute('aria-invalid')).toBe('true');
    expect(control?.getAttribute('aria-describedby')).toBe(`${testId}-error`);
  });

  it('wires the gender select error without an aria-invalid of its own', async () => {
    const fixture = await submitWith({ 'profile.gender': ['Pick one.'] });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('#staff-gender-error')?.textContent).toContain('Pick one.');
    expect(
      host.querySelector('[data-testid="staff-gender"]')?.getAttribute('aria-describedby'),
    ).toBe('staff-gender-error');
  });

  // `<label for>` on a mat-select is inert: the host is a role="combobox" div,
  // not a labelable control, so the name has to come from aria-label.
  it('names both selects without an inert label association', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('label[for="staff-gender"]')).toBeNull();
    expect(host.querySelector('label[for="staff-address-type"]')).toBeNull();
    expect(host.querySelector('[data-testid="staff-gender"]')?.getAttribute('aria-label')).toBe(
      'vendorStaff.form.fields.gender',
    );
    expect(
      host.querySelector('[data-testid="staff-address-type"]')?.getAttribute('aria-label'),
    ).toBe('vendorStaff.form.fields.addressType');
  });

  it('keeps the account-field errors wired to their inputs', async () => {
    const fixture = await submitWith({ email: ['That email is taken.'] });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('#staff-email-error')?.getAttribute('role')).toBe('alert');
    expect(
      host.querySelector('[data-testid="staff-email"]')?.getAttribute('aria-describedby'),
    ).toBe('staff-email-error');
  });

  // `address.address` is `required_with:address` and Laravel counts the bag as
  // present as soon as it is sent, so an all-null `address{}` turned every
  // address-less submit into a 422 on a field left deliberately empty.
  it('omits the address bag entirely when no address field was filled', async () => {
    const fixture = await build();
    fillRequired(fixture);
    api.createRecord.mockReturnValue(of({ id: 12 }));

    fixture.componentInstance.submit();
    await fixture.whenStable();

    const payload = api.createRecord.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({ name: 'Amal Farouk', profile: expect.any(Object) }),
    );
    expect('address' in payload).toBe(false);
  });

  it('still submits the nested address bag once any address field is filled', async () => {
    const fixture = await build();
    fillRequired(fixture);
    // The street line comes along because a filled sibling makes it required.
    fixture.componentInstance.form.controls.address.patchValue({
      postal_code: '11311',
      address: '15 Nile St',
    });
    api.createRecord.mockReturnValue(of({ id: 12 }));

    fixture.componentInstance.submit();
    await fixture.whenStable();

    expect(api.createRecord).toHaveBeenCalledWith(
      expect.objectContaining({ address: expect.objectContaining({ postal_code: '11311' }) }),
    );
  });

  // A filled sibling is what flips the street line from optional to required,
  // so the `*` marker has to appear with it rather than being always-on or
  // never-on.
  it('requires the street line only once a sibling address field is filled', async () => {
    const fixture = await build();
    expect(fixture.componentInstance.addressLineRequired()).toBe(false);

    fixture.componentInstance.form.controls.address.patchValue({ phone: '+201234567890' });
    fixture.detectChanges();

    expect(fixture.componentInstance.addressLineRequired()).toBe(true);
    expect(fixture.componentInstance.form.controls.address.controls.address.valid).toBe(false);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="staff-address-line"]')
        ?.getAttribute('aria-required'),
    ).toBe('true');
  });

  // Create runs `VendorAdminPasswordRules::rules(required: true, confirmed:
  // true)`: min:8 alone let an all-lowercase password reach the API.
  it('rejects a password that misses the backend composition rules', async () => {
    const fixture = await build();
    fixture.componentInstance.form.patchValue({
      name: 'Amal Farouk',
      email: 'amal@example.test',
      password: 'lowercaseonly',
      password_confirmation: 'lowercaseonly',
    });

    fixture.componentInstance.submit();
    await fixture.whenStable();

    expect(api.createRecord).not.toHaveBeenCalled();
    expect(fixture.componentInstance.form.controls.password.hasError('passwordPolicy')).toBe(true);
  });
});
