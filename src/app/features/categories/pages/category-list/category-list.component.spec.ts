import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorCategory } from '../../models/category.model';
import { CategoriesApiService } from '../../services/categories-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CategoryListComponent } from './category-list.component';

describe('CategoryListComponent', () => {
  const api = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (
    items: VendorCategory[],
    total = items.length,
    current = 1,
    perPage = 15,
  ): Paginated<VendorCategory> => ({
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

  const category = (
    id: number,
    overrides: Partial<VendorCategory> = {},
  ): VendorCategory => ({
    id,
    parent_id: null,
    name: `Category ${id}`,
    slug: `category-${id}`,
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: id,
    ...overrides,
  });

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<CategoryListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CategoryListComponent],
        providers: [
          provideRouter([{ path: 'categories', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: CategoriesApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
  });

  it('renders the rows through app-data-table with the entity-card count from pagination.total', async () => {
    api.list.mockReturnValue(of(page([category(1), category(2)])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(2);
    expect(host.querySelector('[data-testid="view-category-2"]')).not.toBeNull();
    expect(host.textContent).toContain('Category 1');
    expect(host.textContent).toContain('category-2');
    // The headline count is the server's pagination total, not the rows on
    // this page.
    expect(host.textContent).toContain('(2)');
  });

  it('passes the page/per_page URL query into the list call', async () => {
    api.list.mockReturnValue(of(page([category(21)], 40, 2, 10)));

    await build({ page: '2', per_page: '10' });

    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 2, per_page: 10 }));
  });

  it('re-fetches when the URL query changes (pager navigation)', async () => {
    api.list.mockReturnValue(of(page([category(1)])));

    const fixture = await build();

    api.list.mockReturnValue(of(page([category(31)], 60, 3, 25)));
    queryParamMap$.next(convertToParamMap({ page: '3', per_page: '25' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, per_page: 25 }));
    expect(fixture.nativeElement.textContent).toContain('Category 31');
  });

  // The Parent cell resolves through the embedded `parent` object first, then
  // the one-shot parent-names index (`CategoryParentNamesService`, fetched
  // with per_page 200), and only then degrades to the muted `#id`.
  it('falls back to the parent-names index when the payload lacks the parent object', async () => {
    // The loader (per_page 200) and the paged list hit the same stub, so
    // branch on the query: the loader gets the id→name index, the list gets a
    // row whose payload carries parent_id but no parent embed.
    api.list.mockImplementation((query?: { per_page?: number }) =>
      query?.per_page === 200
        ? of(page([category(7, { name: 'Root Dept' })]))
        : of(page([category(2, { parent_id: 7 })])),
    );


    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-entity-link')).not.toBeNull();
    expect(host.textContent).toContain('Root Dept');
    expect(host.textContent).not.toContain('#7');
    // The cell is a real link to the parent category.
    const link = host.querySelector<HTMLAnchorElement>('app-entity-link a');
    expect(link?.getAttribute('href')).toContain('/categories/7');
  });

  it('degrades to the muted #id when neither source has the parent name', async () => {
    api.list.mockImplementation((query?: { per_page?: number }) =>
      query?.per_page === 200
        ? of(page([]))
        : of(page([category(2, { parent_id: 9 })])),
    );

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-entity-link')).not.toBeNull();
    // No name anywhere: the projected `#9` fallback is what renders.
    expect(host.textContent).toContain('#9');
    expect(host.textContent).not.toContain('Root Dept');
  });

  // No filter bar: `isFiltered` is pinned to false, so an empty page is
  // ALWAYS the true-empty state and the filtered-empty branch never renders —
  // even with a stray `?search=` in the URL.
  it('shows the true-empty state and never the filtered-empty one', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="categories-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="categories-filtered-empty"]')).toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
  });

  it('renders the error state with a retry when the list fails, and recovers through retry()', async () => {
    api.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('errors.server');

    api.list.mockReturnValue(of(page([category(1)])));
    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-error-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="view-category-1"]')).not.toBeNull();
  });
});
