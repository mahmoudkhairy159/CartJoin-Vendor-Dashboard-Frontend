import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ProductType } from '@domain/enums/product-type';
import { BrandsReferenceApiService } from '../../services/brands-reference-api.service';
import { CategoriesReferenceApiService } from '../../services/categories-reference-api.service';
import { ProductFormComponent } from './product-form.component';
import { EntityMultiPickerComponent } from '@shared/components/entity-multi-picker/entity-multi-picker.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const EMPTY_PAGE = {
  items: [],
  pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
};

/**
 * The brand/category `entity-select` sources are not the point of this spec —
 * doubled the same way `testing/reference-data.stub.ts` doubles the geo
 * cascade and currency select, so a mount does not issue a live request.
 */
function provideReferenceDataStubs(): Provider[] {
  return [
    { provide: BrandsReferenceApiService, useValue: { list: () => of(EMPTY_PAGE), show: () => of(undefined) } },
    { provide: CategoriesReferenceApiService, useValue: { list: () => of(EMPTY_PAGE) } },
  ];
}

function product(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 5,
    tenant_id: 1,
    vendor_id: 1,
    brand_id: null,
    type: ProductType.SIMPLE,
    status: 1,
    sku: 'SKU-5',
    slug: 'my-product',
    image: null,
    image_url: null,
    sort_order: null,
    is_featured: false,
    weight: null,
    weight_unit: null,
    width: null,
    height: null,
    depth: null,
    dimension_unit: null,
    tax_class_id: null,
    published_at: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    name: 'My product',
    categories: [{ id: 3, name: 'Widgets', pivot: { is_primary: true } }],
    translations: {
      en: { name: 'My product', slug: 'my-product', description: '' },
      ar: { name: 'منتجي', slug: 'my-product-ar', description: '' },
    },
    ...overrides,
  };
}

describe('ProductFormComponent', () => {
  let fixture: ComponentFixture<ProductFormComponent>;
  let http: HttpTestingController;

  function setUp(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [ProductFormComponent],
      providers: [
        provideRouter([{ path: 'products', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        ...provideReferenceDataStubs(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(params)) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function render(): void {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();
  }

  function fillRequired(): void {
    fixture.componentInstance.form.patchValue({
      type: ProductType.SIMPLE,
      en: { name: 'My product', description: '' },
      ar: { name: 'منتجي', description: '' },
    });
  }

  afterEach(() => {
    http.verify();
  });

  it('shows the existing cover inside the shared drop zone and removes it through the existing update', () => {
    setUp({ id: '5' });
    render();
    http.expectOne(apiUrl('product/products/5')).flush({
      success: true,
      statusCode: 200,
      data: product({ image_url: '/cover.webp' }),
    });
    fixture.detectChanges();
    const zone = fixture.nativeElement.querySelector('[data-testid="product-image"]');
    expect(zone.querySelector('img')?.getAttribute('src')).toBe('/cover.webp');
    zone.querySelector('[data-testid="product-image-clear"]').click();
    fixture.detectChanges();
    expect(zone.querySelector('img')).toBeNull();
    fixture.componentInstance.submit();
    const write = http.expectOne(
      (request) => request.url === apiUrl('product/products/5') && request.method === 'PUT',
    );
    expect(write.request.body.image).toBeNull();
  });

  it('uses a payload brand name even when the lookup page does not include it', async () => {
    setUp({ id: '5' });
    render();
    http.expectOne(apiUrl('product/products/5')).flush({
      success: true,
      statusCode: 200,
      data: product({ brand_id: 999, brand: { id: 999, name: 'Northstar' } }),
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const values = Array.from(
      fixture.nativeElement.querySelectorAll(
        'app-entity-select input',
      ) as NodeListOf<HTMLInputElement>,
    ).map((input) => input.value);
    expect(values).toContain('Northstar');
    expect(values).not.toContain('#999');
  });

  it('never includes a status field on create — StoreProductRequest marks it `prohibited`', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('product/products') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(Object.keys(body)).not.toContain('status');
    expect(body).not.toHaveProperty('slug');
    expect(body['en']).not.toHaveProperty('slug');
    expect(body['ar']).not.toHaveProperty('slug');
  });

  it('always sends categories on create, even empty — a create is authoritative', () => {
    setUp();
    render();

    fillRequired();
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('product/products') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(body['categories']).toEqual([]);
  });

  it('omits categories and status on an untouched edit', () => {
    setUp({ id: '5' });
    render();
    http
      .expectOne((r) => r.url === apiUrl('product/products/5') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: product(),
      });
    fixture.detectChanges();

    fixture.componentInstance.submit();

    // No new `image` File was picked, so `updateRecord` sends a plain JSON
    // PUT rather than the `_method=PUT`-spoofed multipart POST.
    const body = http.expectOne((r) => r.url === apiUrl('product/products/5') && r.method === 'PUT')
      .request.body as Record<string, unknown>;

    expect(Object.keys(body)).not.toContain('categories');
    expect(Object.keys(body)).not.toContain('status');
    expect(body).not.toHaveProperty('slug');
    expect(body['en']).not.toHaveProperty('slug');
    expect(body['ar']).not.toHaveProperty('slug');
  });

  it('includes categories once the picker is touched on edit', () => {
    setUp({ id: '5' });
    render();
    http
      .expectOne((r) => r.url === apiUrl('product/products/5') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: product(),
      });
    fixture.detectChanges();

    fixture.componentInstance.form.patchValue({ categories: [3, 7] });
    fixture.componentInstance.onCategoriesChanged();
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('product/products/5') && r.method === 'PUT')
      .request.body as Record<string, unknown>;

    expect(body['categories']).toEqual([3, 7]);
  });

  it('hydrates category names and keeps the first selected chip primary when editing', () => {
    setUp({ id: '5' });
    render();
    http
      .expectOne((r) => r.url === apiUrl('product/products/5') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: product(),
      });
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.entity-multi-picker__chip')?.textContent).toContain('Widgets');
    expect(host.querySelector('.entity-multi-picker__chip')?.textContent).not.toContain('#3');
    expect(host.querySelector('.entity-multi-picker__primary')?.textContent).toContain(
      'products.form.primaryCategory',
    );

    const picker: EntityMultiPickerComponent = fixture.debugElement.query(
      By.directive(EntityMultiPickerComponent),
    ).componentInstance;
    picker.onSelected({ id: 7, name: 'Stationery' });
    picker.remove(3);
    fixture.detectChanges();
    expect(host.querySelector('.entity-multi-picker__chip')?.textContent).toContain('Stationery');
    expect(host.querySelectorAll('.entity-multi-picker__primary')).toHaveLength(1);
    fixture.componentInstance.submit();
    const update = http.expectOne(
      (r) => r.url === apiUrl('product/products/5') && r.method === 'PUT',
    );
    expect(update.request.body.categories).toEqual([7]);
  });
});
