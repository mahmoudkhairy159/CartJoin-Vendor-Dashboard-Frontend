import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { Product } from '@domain/models/product.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductPricesApiService } from '../../services/product-prices-api.service';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductDetailComponent } from './product-detail.component';

describe('ProductDetailComponent', () => {
  const api = { showRecord: vi.fn(), submitForReview: vi.fn() };
  const pricesApi = { list: vi.fn() };

  const product = (overrides: Partial<Product> = {}): Product =>
    ({
      id: 42,
      tenant_id: 1,
      vendor_id: 1,
      brand_id: null,
      type: ProductType.SIMPLE,
      status: ProductStatus.DRAFT,
      sku: 'SKU-42',
      slug: 'product-42',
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
      created_at: '2026-01-02T00:00:00+00:00',
      updated_at: '2026-01-02T00:00:00+00:00',
      name: 'Product 42',
      categories: [],
      variants: [
        {
          id: 9,
          sku: 'SKU-9',
          name: 'Small',
          price: 19.99,
          compare_at_price: 24.99,
          is_active: true,
          sort_order: 1,
        },
      ],
      ...overrides,
    }) as Product;

  const build = async (): Promise<ComponentFixture<ProductDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ProductDetailComponent],
        providers: [
          provideRouter([{ path: 'products', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ProductsApiService, useValue: api },
          { provide: ProductPricesApiService, useValue: pricesApi },
          {
            provide: ActivatedRoute,
            useValue: {
              // `app-detail-tabs` reads the selected tab from the query.
              paramMap: of(convertToParamMap({ id: '42' })),
              queryParamMap: of(convertToParamMap({})),
              snapshot: { queryParamMap: convertToParamMap({}) },
            },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(ProductDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.showRecord.mockReset();
    api.submitForReview.mockReset();
    pricesApi.list.mockReset();
    pricesApi.list.mockReturnValue(of([]));
    api.showRecord.mockReturnValue(of(product()));
  });

  // The variants used to be a <ul> of flex rows: no header, so the bare
  // number in the second column was an unlabelled figure, and no mobile stack.
  it('renders the variants through app-data-table with real column headers', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('ul.product-detail__variant-list')).toBeNull();
    const table = host.querySelector('app-data-table table');
    expect(table?.getAttribute('aria-label')).toBe('products.detail.variants');
    expect(host.querySelector('[data-testid="product-variant-9"]')?.textContent).toContain('Small');
    const headers = [...host.querySelectorAll('app-data-table th')].map((th) =>
      (th as HTMLElement).textContent?.trim(),
    );
    expect(headers).toContain('products.detail.variantColumns.price');
  });

  it('renders the variant prices verbatim', async () => {
    const fixture = await build();

    expect(fixture.nativeElement.textContent).toContain('19.99');
    expect(fixture.nativeElement.textContent).toContain('24.99');
  });
});
