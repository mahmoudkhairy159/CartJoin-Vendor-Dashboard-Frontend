import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorBrand } from '../../models/brand.model';
import { BrandsApiService } from '../../services/brands-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BrandListComponent } from './brand-list.component';

describe('BrandListComponent', () => {
  const api = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (
    items: VendorBrand[],
    total = items.length,
    current = 1,
    perPage = 15,
  ): Paginated<VendorBrand> => ({
    items,
    pagination: {
      total,
      per_page: perPage,
      current_page: current,
      last_page: Math.max(1, Math.ceil(total / perPage)),
      from: items.length ? (current - 1) * perPage + 1 : null,
      to: items.length ? (current - 1) * perPage + items.length : null,
    },
  });

  const brand = (id: number, overrides: Partial<VendorBrand> = {}): VendorBrand => ({
    id,
    image_url: null,
    website_url: `https://brand${id}.example.com`,
    name: `Brand ${id}`,
    slug: `brand-${id}`,
    description: null,
    sort_order: id,
    ...overrides,
  });

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<BrandListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [BrandListComponent],
        providers: [
          provideRouter([{ path: 'brands', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: BrandsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
  });

  it('renders the rows through app-data-table with the entity-card count from pagination.total', async () => {
    api.list.mockReturnValue(of(page([brand(1), brand(2)], 41)));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(2);
    expect(host.querySelector('[data-testid="view-brand-1"]')).not.toBeNull();
    expect(host.textContent).toContain('Brand 1');
    expect(host.textContent).toContain('brand-2');
    // The headline count is the server's pagination total, not the rows on
    // this page.
    expect(host.textContent).toContain('(41)');
  });

  it('passes the page/per_page URL query into the list call', async () => {
    api.list.mockReturnValue(of(page([brand(21)], 41, 2, 10)));

    await build({ page: '2', per_page: '10' });

    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 2, per_page: 10 }));
  });

  it('re-fetches when the URL query changes (pager navigation)', async () => {
    api.list.mockReturnValue(of(page([brand(1)])));

    const fixture = await build();
    expect(api.list).toHaveBeenCalledTimes(1);

    api.list.mockReturnValue(of(page([brand(51)], 60, 3, 25)));
    queryParamMap$.next(convertToParamMap({ page: '3', per_page: '25' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, per_page: 25 }));
    expect(fixture.nativeElement.textContent).toContain('Brand 51');
  });

  // `BrandController::index` merges `search`, but this pass keeps parity with
  // the other read-only reference lists: no filter bar, `isFiltered` pinned to
  // false. An empty page is ALWAYS the true-empty state, and the
  // filtered-empty branch must never render — even with a stray `?search=` in
  // the URL.
  it('shows the true-empty state and never the filtered-empty one', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="brands-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="brands-filtered-empty"]')).toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
  });

  it('renders the error state with a retry when the list fails, and recovers through retry()', async () => {
    api.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('errors.server');
    expect(fixture.nativeElement.querySelector('app-data-table')).toBeNull();

    api.list.mockReturnValue(of(page([brand(1)])));
    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-error-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="view-brand-1"]')).not.toBeNull();
  });
});
