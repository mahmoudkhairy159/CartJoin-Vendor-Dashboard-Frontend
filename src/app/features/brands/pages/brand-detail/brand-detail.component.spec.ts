import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { VendorBrand } from '../../models/brand.model';
import { BrandsApiService } from '../../services/brands-api.service';
import { SessionStore } from '@core/auth/session.store';
import { signInAsOwner, roleWith, vendorAdminWithPermissions } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BrandDetailComponent } from './brand-detail.component';

/**
 * A staff role holding only `brands.show`. The session.stub's `signInWith`
 * narrows its parameter to `AnyPermissionKey[]`, which predates the catalog
 * reference keys, so the role is composed here against the stub fixture
 * instead — `VendorRoleListItem.permissions` accepts `brands.show`.
 */
const signInAsBrandReader = (): SessionStore => {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  const admin = vendorAdminWithPermissions([]);
  session.setVendorAdmin({ ...admin, role: { ...roleWith([]), permissions: ['brands.show'] } });
  return session;
};

describe('BrandDetailComponent', () => {
  const api = { show: vi.fn() };

  const brand = (overrides: Partial<VendorBrand> = {}): VendorBrand => ({
    id: 12,
    image_url: null,
    website_url: 'https://acme.example.com',
    name: 'Acme',
    slug: 'acme',
    description: 'Old school supplier',
    sort_order: 3,
    ...overrides,
  });

  const build = async (
    params: Record<string, string> = { id: '12' },
    signIn = signInAsOwner,
  ): Promise<ComponentFixture<BrandDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [BrandDetailComponent],
        providers: [
          provideRouter([{ path: 'brands', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: BrandsApiService, useValue: api },
          {
            // `paramMap` drives the page's own load; `queryParamMap` is read
            // by the shared DetailTabsComponent at construction.
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap(params)),
              queryParamMap: of(convertToParamMap({})),
            },
          },
        ],
      })
      .compileComponents();

    signIn();
    const fixture = TestBed.createComponent(BrandDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
  });

  it('loads the brand from the route :id and renders its core fields', async () => {
    api.show.mockReturnValue(of(brand()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(api.show).toHaveBeenCalledWith(12);
    expect(fixture.componentInstance.brandId()).toBe(12);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.querySelector('app-detail-header')).not.toBeNull();
    expect(host.querySelector('app-detail-header')?.textContent).toContain('Acme');
    expect(host.querySelector('app-detail-tabs')).not.toBeNull();
    expect(host.textContent).toContain('acme');
    expect(host.textContent).toContain('https://acme.example.com');
    expect(host.textContent).toContain('Old school supplier');
  });

  it('shows the not-found state when the API answers 404', async () => {
    api.show.mockReturnValue(throwError(() => ({ statusCode: 404, message: 'not here' })));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(host.querySelector('app-not-found-state')).not.toBeNull();
    expect(host.querySelector('app-detail-header')).toBeNull();
    // A 404 (cross-tenant or unknown id) must never surface as an error.
    expect(host.querySelector('app-error-state')).toBeNull();
  });

  it('shows a retryable error state for a non-404 failure', async () => {
    api.show.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(host.querySelector('app-error-state')).not.toBeNull();
    expect(host.textContent).toContain('errors.server');
  });

  it('retries the load from the error state', async () => {
    api.show.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    api.show.mockReturnValue(of(brand()));
    fixture.componentInstance.reload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.brand()?.name).toBe('Acme');
    expect(fixture.nativeElement.querySelector('app-error-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-detail-header')).not.toBeNull();
  });

  // `/brands/abc` resolves to "no id" before any request is made.
  it('treats a non-numeric route id as not-found without calling the API', async () => {
    const fixture = await build({ id: 'abc' });

    expect(api.show).not.toHaveBeenCalled();
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.nativeElement.querySelector('app-not-found-state')).not.toBeNull();
  });

  it('keeps the products tab only for roles holding vendor.products.show', async () => {
    const readTabLabels = (fixture: ComponentFixture<BrandDetailComponent>): string[] =>
      Array.from(
        fixture.nativeElement.querySelectorAll(
          '.mat-mdc-tab .mdc-tab__text-label',
        ) as NodeListOf<HTMLElement>,
      ).map((label) => label.textContent?.trim() ?? '');

    api.show.mockReturnValue(of(brand()));
    const owner = await build();
    const ownerLabels = readTabLabels(owner);
    expect(ownerLabels).toHaveLength(2);
    expect(ownerLabels).toContain('brands.detail.tabs.overview');
    expect(ownerLabels).toContain('brands.detail.tabs.products');

    api.show.mockReturnValue(of(brand()));
    const staff = await build({ id: '12' }, signInAsBrandReader);
    const staffLabels = readTabLabels(staff);
    expect(staffLabels).toHaveLength(1);
    expect(staffLabels).toContain('brands.detail.tabs.overview');
    expect(staffLabels).not.toContain('brands.detail.tabs.products');
  });
});
