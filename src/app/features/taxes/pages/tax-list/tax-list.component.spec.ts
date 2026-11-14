import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Tax } from '../../models/tax.model';
import { TaxesApiService } from '../../services/taxes-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TaxListComponent } from './tax-list.component';

describe('TaxListComponent', () => {
  const api = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: Tax[]): Paginated<Tax> => ({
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

  const tax = (): Tax =>
    ({ id: 2, code: 'VAT', name: 'VAT', rate: '15.00', country_name: 'SA' }) as unknown as Tax;

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<TaxListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TaxListComponent],
        providers: [
          provideRouter([{ path: 'taxes', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: TaxesApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(TaxListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
  });

  // `TaxController::index` takes no search/filter params, so `isFiltered` is
  // structurally false: an empty page is ALWAYS the true-empty state, and the
  // filtered-empty branch must never render.
  it('shows the true-empty state and never the filtered-empty one', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="taxes-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="taxes-filtered-empty"]')).toBeNull();
  });

  it('renders the error state with a retry when the list fails', async () => {
    api.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('errors.server');
  });

  // The row action used to borrow the reviews feature's key.
  it('labels the row action with the taxes feature’s own key', async () => {
    api.list.mockReturnValue(of(page([tax()])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="view-tax-2"]')).not.toBeNull();
    // The row action renders through the shared app-row-action with the
    // unified label key.
    expect(host.textContent).toContain('common.view');
    expect(host.textContent).not.toContain('reviews.actions.view');
  });
});
