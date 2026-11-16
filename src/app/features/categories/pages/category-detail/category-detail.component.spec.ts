import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorCategory } from '../../models/category.model';
import { CategoriesApiService } from '../../services/categories-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CategoryDetailComponent } from './category-detail.component';

describe('CategoryDetailComponent', () => {
  const api = { show: vi.fn(), list: vi.fn() };

  const page = (items: VendorCategory[]): Paginated<VendorCategory> => ({
    items,
    pagination: {
      total: items.length,
      per_page: 200,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const category = (overrides: Partial<VendorCategory> = {}): VendorCategory => ({
    id: 12,
    parent_id: 7,
    parent: { id: 7, name: 'Root Dept' },
    name: 'Chairs',
    slug: 'chairs',
    description: 'Things to sit on',
    image_url: null,
    icon_url: null,
    sort_order: 4,
    ...overrides,
  });

  const build = async (
    params: Record<string, string> = { id: '12' },
  ): Promise<ComponentFixture<CategoryDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CategoryDetailComponent],
        providers: [
          provideRouter([{ path: 'categories', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: CategoriesApiService, useValue: api },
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

    signInAsOwner();
    const fixture = TestBed.createComponent(CategoryDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.list.mockReset();
    // The page's constructor also kicks off the parent-names index fetch
    // (CategoryParentNamesService); keep it quiet unless a test cares.
    api.list.mockReturnValue(of(page([])));
  });

  it('loads the category from the route :id and renders its core fields', async () => {
    api.show.mockReturnValue(of(category()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(api.show).toHaveBeenCalledWith(12);
    expect(fixture.componentInstance.categoryId()).toBe(12);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.querySelector('app-detail-header')).not.toBeNull();
    expect(host.querySelector('app-detail-header')?.textContent).toContain('Chairs');
    expect(host.querySelector('app-detail-tabs')).not.toBeNull();
    expect(host.textContent).toContain('chairs');
    expect(host.textContent).toContain('Things to sit on');
  });

  it('renders the parent as a link using the embedded parent name', async () => {
    api.show.mockReturnValue(of(category()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const link = host.querySelector<HTMLAnchorElement>('app-entity-link a');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toContain('/categories/7');
    expect(link?.textContent).toContain('Root Dept');
    expect(link?.textContent).not.toContain('#7');
  });

  // Payloads without the `parent` object degrade to the parent-names index
  // (fetched once by the page's constructor); with neither source the cell
  // falls back to the muted `#id`, and a null `parent_id` renders the dash.
  it('falls back to the parent-names index when the payload lacks the parent embed', async () => {
    api.show.mockReturnValue(of(category({ parent: undefined })));
    api.list.mockReturnValue(
      of(page([category({ id: 7, name: 'Root Dept', parent_id: null, parent: undefined })])),
    );

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const link = host.querySelector<HTMLAnchorElement>('app-entity-link a');
    expect(link?.textContent).toContain('Root Dept');
  });

  it('renders the dash instead of a parent link when parent_id is null', async () => {
    api.show.mockReturnValue(of(category({ parent_id: null, parent: null })));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-entity-link')).toBeNull();
    expect(host.textContent).toContain('—');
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

  it('shows a retryable error state for a non-404 failure, and recovers through reload', async () => {
    api.show.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('errors.server');

    api.show.mockReturnValue(of(category()));
    fixture.componentInstance.reload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.category()?.name).toBe('Chairs');
    expect(fixture.nativeElement.querySelector('app-error-state')).toBeNull();
  });

  // `/categories/abc` resolves to "no id" before any request is made.
  it('treats a non-numeric route id as not-found without calling the API', async () => {
    const fixture = await build({ id: 'abc' });

    expect(api.show).not.toHaveBeenCalled();
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.nativeElement.querySelector('app-not-found-state')).not.toBeNull();
  });
});
