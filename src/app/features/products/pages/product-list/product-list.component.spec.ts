import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Product } from '@domain/models/product.model';
import { BrandsReferenceApiService } from '../../services/brands-reference-api.service';
import { CategoriesReferenceApiService } from '../../services/categories-reference-api.service';
import { ProductsApiService } from '../../services/products-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductListComponent } from './product-list.component';

describe('ProductListComponent', () => {
  const api = { listRecords: vi.fn(), submitForReview: vi.fn() };
  const brandsApi = { list: vi.fn() };
  const categoriesApi = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: Product[]): Paginated<Product> => ({
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const product = (): Product => ({ id: 7, name: 'Kettle', status: 'DRAFT' }) as unknown as Product;

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<ProductListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ProductListComponent],
        providers: [
          provideRouter([{ path: 'products', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ProductsApiService, useValue: api },
          { provide: BrandsReferenceApiService, useValue: brandsApi },
          { provide: CategoriesReferenceApiService, useValue: categoriesApi },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.listRecords.mockReset();
    api.submitForReview.mockReset();
    brandsApi.list.mockReset().mockReturnValue(of(page([] as unknown as Product[])));
    categoriesApi.list.mockReset().mockReturnValue(of(page([] as unknown as Product[])));
  });

  // Searching for something that does not exist must not claim "No products
  // yet" and offer a Create button — that is the true-empty state.
  it('shows the filtered-empty state when a search returns nothing', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="products-filtered-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="products-empty"]')).toBeNull();
    expect(host.textContent).toContain('products.list.filteredEmpty.title');
    expect(host.textContent).not.toContain('products.list.empty.title');
  });

  it('shows the true-empty state when nothing is filtering the list', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="products-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="products-filtered-empty"]')).toBeNull();
  });

  it('clears the search from the URL when the filtered-empty action is used', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.clearFilters();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ search: null }) }),
    );
  });

  it('still renders the table when the filtered page has rows', async () => {
    api.listRecords.mockReturnValue(of(page([product()])));

    const fixture = await build({ search: 'ket' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('[data-testid="products-filtered-empty"]')).toBeNull();
    expect(host.querySelector('[data-testid="product-row-menu-7"]')).not.toBeNull();
  });
});
