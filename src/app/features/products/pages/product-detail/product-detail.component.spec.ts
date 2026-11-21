import { notifyDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';

import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { Product } from '@domain/models/product.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductPricesApiService } from '../../services/product-prices-api.service';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductDetailComponent } from './product-detail.component';

describe('ProductDetailComponent', () => {
  const api = { showRecord: vi.fn(), submitForReview: vi.fn(), destroy: vi.fn() };
  const pricesApi = { list: vi.fn() };

  /** `app-detail-tabs` reads `?tab=` from here, so each test can open a tab. */
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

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
      is_publishable: true,
      created_at: '2026-01-02T00:00:00+00:00',
      updated_at: '2026-01-02T00:00:00+00:00',
      name: 'Product 42',
      categories: [],
      translations: {
        en: {
          name: 'Product 42',
          slug: 'product-42',
          description: 'An English description',
          short_description: null,
          meta_title: null,
          meta_description: null,
        },
        ar: {
          name: 'منتج ٤٢',
          slug: 'product-42-ar',
          description: 'وصف عربي',
          short_description: null,
          meta_title: null,
          meta_description: null,
        },
      },
      images: [
        { id: 7, url: 'https://cdn.test/b.jpg', alt_text: null, is_primary: false, sort_order: 2 },
        {
          id: 8,
          url: 'https://cdn.test/a.jpg',
          alt_text: 'Front view',
          is_primary: true,
          sort_order: 5,
        },
      ],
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

  const build = async (tab?: string): Promise<ComponentFixture<ProductDetailComponent>> => {
    queryParams = new BehaviorSubject(convertToParamMap(tab ? { tab } : {}));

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
              paramMap: of(convertToParamMap({ id: '42' })),
              queryParamMap: queryParams.asObservable(),
              snapshot: { queryParamMap: queryParams.value },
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

  const tabLabels = (fixture: ComponentFixture<ProductDetailComponent>): string[] =>
    [...fixture.nativeElement.querySelectorAll('[data-testid="product-detail-tabs"] .mat-mdc-tab')]
      .map((tab) => (tab as HTMLElement).textContent?.trim() ?? '')
      .filter(Boolean);

  beforeEach(() => {
    api.showRecord.mockReset();
    api.submitForReview.mockReset();
    api.destroy.mockReset();
    pricesApi.list.mockReset();
    pricesApi.list.mockReturnValue(of([]));
    api.showRecord.mockReturnValue(of(product()));
  });

  it('only renders the latest locale while keeping the open media tab', async () => {
    const fixture = await build('media');
    const outdated = new Subject<Product>();
    api.showRecord.mockReturnValueOnce(outdated);
    notifyDashboardLanguageChange();
    expect(outdated.observed).toBe(true);

    api.showRecord.mockReturnValueOnce(of(product({ name: 'حقيبة قماشية' })));
    notifyDashboardLanguageChange();
    expect(outdated.observed).toBe(false);
    outdated.next(product({ name: 'Outdated translation' }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-detail-header').textContent).toContain('حقيبة قماشية');
    expect(fixture.nativeElement.querySelector('[data-testid="product-media-gallery"]')).not.toBeNull();
  });

  it('exposes overview, media, variants and pricing as horizontal tabs', async () => {
    const fixture = await build();
    const labels = tabLabels(fixture);

    expect(labels.some((label) => label.includes('products.detail.tabs.overview'))).toBe(true);
    expect(labels.some((label) => label.includes('products.detail.tabs.media'))).toBe(true);
    expect(labels.some((label) => label.includes('products.detail.tabs.variants'))).toBe(true);
    expect(labels.some((label) => label.includes('products.detail.tabs.pricing'))).toBe(true);
  });

  // The counts are read off the show response, so a tab says how much is
  // behind it before it is ever opened (and stamped).
  it('labels the media and variants tabs with their counts', async () => {
    const fixture = await build();
    const labels = tabLabels(fixture);

    expect(labels.find((label) => label.includes('products.detail.tabs.media'))).toContain('2');
    expect(labels.find((label) => label.includes('products.detail.tabs.variants'))).toContain('1');
  });

  describe('overview tab', () => {
    it('renders the identity facts and both locale blocks', async () => {
      const fixture = await build();
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('.entity-detail__facts')).not.toBeNull();
      const locales = [...host.querySelectorAll('.entity-detail__locale')].map((article) =>
        article.getAttribute('lang'),
      );
      expect(locales).toEqual(['en', 'ar']);
      expect(host.textContent).toContain('An English description');
      expect(host.textContent).toContain('وصف عربي');
    });

    // `is_publishable` rides along with `variants` on every show response and
    // was rendered nowhere before this.
    it('surfaces is_publishable', async () => {
      const fixture = await build();
      const fact: HTMLElement | null = fixture.nativeElement.querySelector(
        '[data-testid="product-publishable"]',
      );

      expect(fact?.textContent).toContain('products.detail.publishable');
      expect(fact?.textContent).toContain('products.detail.publishableYes');
    });

    // `undefined` means the server did not say — never a confident "not ready".
    it('renders the empty value when is_publishable is absent', async () => {
      api.showRecord.mockReturnValue(of(product({ is_publishable: undefined })));
      const fixture = await build();
      const fact: HTMLElement | null = fixture.nativeElement.querySelector(
        '[data-testid="product-publishable"]',
      );

      expect(fact?.textContent).not.toContain('products.detail.publishableNo');
      expect(fact?.textContent).toContain('products.emptyValue');
    });

    // The variants table moved out of the overview into its own tab.
    it('no longer stacks the variants table inside the overview', async () => {
      const fixture = await build();

      expect(fixture.nativeElement.querySelector('[data-testid="product-variant-9"]')).toBeNull();
    });
  });

  describe('media tab', () => {
    it('renders product.images[] with the primary image first', async () => {
      const fixture = await build('media');
      const host: HTMLElement = fixture.nativeElement;

      const items = [...host.querySelectorAll('.product-media__item')];
      expect(items).toHaveLength(2);
      // id 8 is_primary, id 7 has the lower sort_order — primary still wins.
      expect(items[0]?.getAttribute('data-testid')).toBe('product-image-8');
      expect(items[1]?.getAttribute('data-testid')).toBe('product-image-7');
      expect(items[0]?.querySelector('img')?.getAttribute('alt')).toBe('Front view');
      expect(items[0]?.textContent).toContain('products.detail.media.primary');
    });

    // A gallery image with no alt text still gets a caption, and the <img>
    // falls back to the product name rather than shipping a null alt.
    it('falls back to the product name for a missing alt text', async () => {
      const fixture = await build('media');
      const second: HTMLElement | null = fixture.nativeElement.querySelector(
        '[data-testid="product-image-7"]',
      );

      expect(second?.querySelector('img')?.getAttribute('alt')).toBe('Product 42');
      expect(second?.textContent).toContain('products.detail.media.altMissing');
    });

    it('shows an empty state when the product has no gallery images', async () => {
      api.showRecord.mockReturnValue(of(product({ images: [] })));
      const fixture = await build('media');
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('[data-testid="product-media-gallery"]')).toBeNull();
      expect(host.textContent).toContain('products.detail.media.empty');
    });
  });

  describe('variants tab', () => {
    // The variants used to be a <ul> of flex rows: no header, so the bare
    // number in the second column was an unlabelled figure, and no mobile stack.
    it('renders the variants through app-data-table with real column headers', async () => {
      const fixture = await build('variants');
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('ul.product-detail__variant-list')).toBeNull();
      const table = host.querySelector('app-data-table table');
      expect(table?.getAttribute('aria-label')).toBe('products.detail.variants');
      expect(host.querySelector('[data-testid="product-variant-9"]')?.textContent).toContain(
        'Small',
      );
      const headers = [...host.querySelectorAll('app-data-table th')].map((th) =>
        (th as HTMLElement).textContent?.trim(),
      );
      expect(headers).toContain('products.detail.variantColumns.price');
    });

    it('renders the variant prices verbatim', async () => {
      const fixture = await build('variants');

      expect(fixture.nativeElement.textContent).toContain('19.99');
      expect(fixture.nativeElement.textContent).toContain('24.99');
    });

    it('shows an empty state when the product has no variants', async () => {
      api.showRecord.mockReturnValue(of(product({ variants: [] })));
      const fixture = await build('variants');

      expect(fixture.nativeElement.textContent).toContain('products.detail.noVariants');
    });
  });

  describe('related tabs', () => {
    it('appends the four scoped related tabs after catalog and publication review tabs', async () => {
      const fixture = await build();
      const labels = tabLabels(fixture);

      expect(labels).toHaveLength(9);
      expect(labels[0]).toContain('products.detail.tabs.overview');
      expect(labels[1]).toContain('productReview.title');
      expect(labels[2]).toContain('products.detail.tabs.media');
      expect(labels[3]).toContain('products.detail.tabs.variants');
      expect(labels[4]).toContain('products.detail.tabs.pricing');
      expect(labels[5]).toContain('nav.inventoryBalances');
      expect(labels[6]).toContain('nav.reviews');
      expect(labels[7]).toContain('nav.questions');
      expect(labels[8]).toContain('nav.orders');
    });

    // The honest half: every related list is pinned to THIS product, and the
    // permission each tab is gated on is the real key for its list.
    it('scopes each related tab to this product and gates it on its own key', async () => {
      const fixture = await build();
      const tabs = fixture.componentInstance.relatedTabs();

      expect(tabs.map((tab) => tab.id)).toEqual([
        'inventory-balances',
        'reviews',
        'questions',
        'orders',
      ]);
      tabs.forEach((tab) => expect(tab.scope).toEqual({ productId: 42 }));
      expect(tabs.map((tab) => tab.permission)).toEqual([
        'inventory.balances.show',
        'reviews.show',
        'reviews.show',
        'orders.show',
      ]);
    });

    // Memoized on (type, id): a reload of the same record must not hand
    // `[relatedTabs]` a new array, which would tear down and refetch whichever
    // related list is open.
    it('keeps the related-tab array identity stable across reloads', async () => {
      const fixture = await build();
      const before = fixture.componentInstance.relatedTabs();

      fixture.componentInstance.reload();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(fixture.componentInstance.relatedTabs()).toBe(before);
    });

    // Nothing is embedded until a related tab is actually opened — the four
    // record tabs are still fed by the single `show` response.
    it('renders no related list while a record tab is selected', async () => {
      const fixture = await build();

      expect(fixture.nativeElement.querySelector('app-related-list')).toBeNull();
    });
  });
});
