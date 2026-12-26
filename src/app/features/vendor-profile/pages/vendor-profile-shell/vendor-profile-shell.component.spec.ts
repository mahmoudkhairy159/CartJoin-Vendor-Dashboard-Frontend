import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { tenantIdentityInterceptor } from '@core/interceptors/tenant-identity.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { validateVendorLogo } from '@shared/validators/vendor.validators';
import AR from '../../../../../../public/i18n/ar.json';
import EN from '../../../../../../public/i18n/en.json';
import { VendorProfile } from '../../models/vendor-profile.model';
import { VendorProfileApiService } from '../../services/vendor-profile-api.service';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import { provideGeoLookupStub } from '../../../../../testing/reference-data.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorProfileShellComponent } from './vendor-profile-shell.component';

describe('VendorProfileShellComponent', () => {
  let fixture: ComponentFixture<VendorProfileShellComponent>;
  let component: VendorProfileShellComponent;
  let api: { show: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };

  const mount = async (
    show: () => Observable<VendorProfile | undefined> = () => of(profile()),
  ): Promise<void> => {
    TestBed.resetTestingModule();
    api = { show: vi.fn(show), update: vi.fn(() => of(undefined)) };

    await TestBed.configureTestingModule({
      imports: [VendorProfileShellComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideGeoLookupStub(),
        { provide: VendorProfileApiService, useFactory: () => api },
      ],
    }).compileComponents();

    signInWith([
      VENDOR_PROFILE_PERMISSIONS.profileView,
      VENDOR_PROFILE_PERMISSIONS.documentsView,
      VENDOR_PROFILE_PERMISSIONS.payoutAccountsView,
    ]);

    fixture = TestBed.createComponent(VendorProfileShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('offers the logo formats accepted by the vendor profile update', async () => {
    await mount();
    await fixture.whenStable();
    const picker = root().querySelector<HTMLInputElement>('app-avatar-field input[type=file]');
    const formats = picker?.accept.split(',') ?? [];
    expect(formats).toContain('image/webp');
    expect(formats).not.toContain('image/svg+xml');
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(formats).toContain(type);
      expect(validateVendorLogo(new File(['logo'], 'logo', { type }))).toBeNull();
    }
    const untyped = new File(['logo'], 'LOGO.WEBP', { type: 'application/octet-stream' });
    Object.defineProperty(untyped, 'size', { value: 15000 * 1024 });
    expect(validateVendorLogo(untyped)).toBeNull();
    expect(validateVendorLogo(new File(['logo'], 'logo.gif'))).toBe('vendorProfile.form.logoInvalidType');
  });

  it('explains unsupported logos and the upload limit in both catalogues', () => {
    const oversized = new File(['logo'], 'logo.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: 15000 * 1024 + 1 });
    for (const file of [new File(['logo'], 'logo.svg', { type: 'image/svg+xml' }), oversized]) {
      const error = validateVendorLogo(file);
      expect(error).toMatch(/^vendorProfile\.form\./);
      for (const catalogue of [EN, AR]) {
        expect(catalogue).toHaveProperty(error ?? '', expect.stringMatching(/\S/));
      }
    }
  });

  it('leads with the store identity that GET /vendors/me already returns', async () => {
    await mount();

    const header = root().querySelector('[data-testid="vendor-profile-header"]');
    expect(header).not.toBeNull();
    expect(header?.textContent).toContain('Northwind Supplies');
    // The account email and the slug (their store URL) were both fetched and
    // dropped by the UI before this.
    expect(header?.textContent).toContain('owner@northwind.test');
    expect(header?.textContent).toContain('northwind-supplies');

    const logo = header?.querySelector('img');
    expect(logo?.getAttribute('src')).toBe('https://cdn.test/logo.png');
    expect(api.show).toHaveBeenCalledTimes(1);
  });

  it('shows the active flag as a status chip rather than dropping it', async () => {
    await mount(() => of(profile({ is_active: false })));

    const chip = root().querySelector('[data-testid="vendor-profile-active-chip"]');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toContain('vendorProfile.shell.inactive');
  });

  it('still renders the four tabs inside the detail shell', async () => {
    await mount();

    expect(root().querySelector('[data-testid="vendor-profile-tabs"]')).not.toBeNull();
    expect(component.tabs.map((tab) => tab.id)).toEqual([
      'profile',
      'addresses',
      'documents',
      'payout-accounts',
    ]);
  });

  it('offers a retry when the store cannot be loaded', async () => {
    await mount(() => throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));

    expect(component.status()).toBe('error');
    // `internalServerErrorResponse` always says "Something went wrong" and puts
    // the raw exception text in `errors[0]`; neither is worth showing, so a 5xx
    // resolves to the app's own server copy rather than the backend's words.
    expect(component.errorMessage()).toBe('errors.server');
    expect(root().querySelector('[data-testid="vendor-profile-header"]')).toBeNull();

    expect(api.show).toHaveBeenCalledTimes(1);
    component.reload();
    expect(api.show).toHaveBeenCalledTimes(2);
  });

  it('names a permissions refusal instead of echoing the bare "Unauthorized"', async () => {
    await mount(() => throwError(() => ({ statusCode: 403, message: 'Unauthorized' }) as ApiError));

    expect(component.status()).toBe('error');
    expect(component.errorMessage()).toBe('errors.forbidden.toast');
  });

  it('explains a rejected workspace rather than repeating "Route not found"', async () => {
    // `ResolveVendorTenantMiddleware` answers 404 `"Route not found"` when the
    // vendor is not an approved vendor of the requested tenant — a different
    // situation from the record-level 404s, which keep their own message.
    await mount(() =>
      throwError(() => ({ statusCode: 404, message: 'Route not found' }) as ApiError),
    );

    expect(component.status()).toBe('not-found');
    expect(component.errorMessage()).toBe('errors.workspaceScope');
  });

  it('still shows a record-specific 404 in the backend’s own words', async () => {
    await mount(() =>
      throwError(() => ({ statusCode: 404, message: 'Vendor not found.' }) as ApiError),
    );

    expect(component.status()).toBe('not-found');
    expect(component.errorMessage()).toBe('Vendor not found.');
  });

  it('keeps the unsaved-changes guard wired to the profile tab', async () => {
    await mount();

    expect(component.hasUnsavedChanges()).toBe(false);
    component.profileDirty.set(true);
    expect(component.hasUnsavedChanges()).toBe(true);
  });
});

describe('VendorProfileShellComponent workspace selling settings', () => {
  let fixture: ComponentFixture<VendorProfileShellComponent>;
  let http: HttpTestingController;
  let workspace: WorkspaceStore;
  let root: HTMLElement;
  const commercePath = '/vendors/me/commerce';
  const page = (number: number, tenant = 1) => {
    const request = http.expectOne((req) => req.url.endsWith(commercePath));
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('X-Tenant-ID')).toBe(String(tenant));
    expect(request.request.params.get('page')).toBe(String(number));
    return request;
  };
  const click = (id: string) => {
    const button = root.querySelector<HTMLButtonElement>(`[data-testid="commerce-${id}"]`);
    expect(button).toBeTruthy();
    button!.click();
    fixture.detectChanges();
  };
  const response = {
    data: {
      fulfillment: {
        timezone: 'Africa/Cairo',
        hours: [{ day: 1, opens: '10:00', closes: '16:00' }],
        delivery_areas: [{ country: 'EG', city: 'Giza' }],
        branches: [{ branch_id: 8, can_stock: 1, can_fulfill: 0 }],
      },
      placements: {
        records: [
          { id: 12, product_id: 42, amount: '1234.5', verified_at: '2026-12-01', cancelled_at: null },
        ],
        last_page: 2,
      },
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VendorProfileShellComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateService({ lang: 'en' }),
        provideRouter([]),
        provideHttpClient(withInterceptors([tenantIdentityInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        provideGeoLookupStub(),
      ],
    }).compileComponents();
    signInWith([
      VENDOR_PROFILE_PERMISSIONS.profileView,
      VENDOR_PROFILE_PERMISSIONS.documentsView,
      VENDOR_PROFILE_PERMISSIONS.payoutAccountsView,
    ]);
    workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([{ tenantId: 1, name: 'First' }, { tenantId: 2, name: 'Second' }]);
    workspace.selectWorkspace(1);
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', EN);
    translate.setTranslation('ar', AR);
    fixture = TestBed.createComponent(VendorProfileShellComponent);
    http = TestBed.inject(HttpTestingController);
    http.expectOne((req) => req.url.endsWith('/vendors/me')).flush({ data: profile() });
    root = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    workspace.clear();
    http.verify();
  });

  it('loads on demand from the profile tab, translates in place and pages placements', () => {
    const tabs = root.querySelector('[data-testid="vendor-profile-tabs"] [role="tablist"]');
    expect(tabs?.querySelectorAll('[role="tab"]')).toHaveLength(4);
    http.expectNone((req) => req.url.endsWith(commercePath));
    click('load');
    page(1).flush(response);
    fixture.detectChanges();
    const panel = root.querySelector('[data-testid="commerce-panel"]')!;
    for (const value of ['Africa/Cairo', 'Monday', '10:00', 'Giza', '#8', '#42', '1,234.50', 'Payment verified']) {
      expect(panel.textContent).toContain(value);
    }
    TestBed.inject(TranslateService).use('ar');
    fixture.detectChanges();
    expect(panel.textContent).toContain('الاثنين');
    expect(panel.textContent).toContain('تم التحقق من الدفع');
    expect(panel.textContent).not.toContain('Payment verified');
    click('next');
    page(2).flush({ data: {
      fulfillment: { branches: [], hours: [] },
      placements: { records: [], last_page: 2 },
    } });
    fixture.detectChanges();
    expect(panel.textContent).not.toContain('#42');
    expect(panel.querySelector<HTMLButtonElement>('[data-testid="commerce-next"]')?.disabled).toBe(true);
    click('previous');
    page(1).flush(response);
    fixture.detectChanges();
    expect(panel.textContent).toContain('#42');
  });

  it('keeps the form visible on a 503, hides diagnostics and retries the failed page', () => {
    click('load');
    page(1).flush(response);
    fixture.detectChanges();
    click('next');
    page(2).flush({ message: 'raw backend diagnostic' }, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.querySelector('app-vendor-profile-tab form')).toBeTruthy();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(EN.errors.server);
    expect(root.textContent).not.toContain('raw backend diagnostic');
    click('load');
    page(2).flush(response);
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain('Giza');
  });

  it('cancels stale pages, resets to page one on a workspace switch and stops on workspace loss', () => {
    click('load');
    page(1).flush(response);
    fixture.detectChanges();
    click('next');
    const pending = page(2);
    workspace.selectWorkspace(2);
    fixture.detectChanges();
    expect(pending.cancelled).toBe(true);
    expect(root.textContent).not.toContain('Giza');
    const second = page(1, 2);
    workspace.clear();
    fixture.detectChanges();
    expect(second.cancelled).toBe(true);
    expect(root.querySelector('[data-testid="commerce-panel"]')).toBeNull();
  });
});

function profile(overrides: Partial<VendorProfile> = {}): VendorProfile {
  return {
    id: 1,
    name: 'Northwind Supplies',
    slug: 'northwind-supplies',
    email: 'owner@northwind.test',
    phone: '+201000000000',
    logo_url: 'https://cdn.test/logo.png',
    website: 'https://northwind.test',
    is_active: true,
    description: null,
    translations: [
      { locale: 'en', name: 'Northwind Supplies', description: null },
      { locale: 'ar', name: 'نورث ويند', description: null },
    ],
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}
