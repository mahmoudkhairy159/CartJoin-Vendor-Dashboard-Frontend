import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { InventoryBalance } from '@domain/models/inventory.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InventoryApiService } from '../../services/inventory-api.service';
import { InventoryBalanceListComponent } from './inventory-balance-list.component';

describe('InventoryBalanceListComponent', () => {
  const api = { listBalances: vi.fn() };

  const emptyPage = (): Paginated<InventoryBalance> => ({
    items: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  });

  const build = async (
    params: Record<string, string> = {},
    scope?: Readonly<Record<string, number>>,
  ): Promise<ComponentFixture<InventoryBalanceListComponent>> => {
    const queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [InventoryBalanceListComponent],
        providers: [
          provideRouter([{ path: 'inventory', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: InventoryApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
          ...(scope ? [{ provide: RELATED_LIST_SCOPE, useValue: scope }] : []),
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(InventoryBalanceListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.listBalances.mockReset();
    api.listBalances.mockReturnValue(of(emptyPage()));
  });

  it('sends no product scope when it is the standalone page', async () => {
    await build();

    expect(api.listBalances).toHaveBeenCalledWith({});
  });

  describe('embedded under RELATED_LIST_SCOPE', () => {
    it('sends the injected product scope on the request', async () => {
      await build({}, { productId: 42 });

      expect(api.listBalances).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
    });

    // `fixedFilters` win over whatever the URL carries, so an embedded stock
    // list cannot be pointed at another product by a query param.
    it('cannot be overridden by a URL query param', async () => {
      await build({ productId: '7' }, { productId: 42 });

      expect(api.listBalances).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
      expect(api.listBalances).not.toHaveBeenCalledWith(
        expect.objectContaining({ productId: 7 }),
      );
    });

    it('hides the standalone page title, filter bar and adjustment action', async () => {
      const fixture = await build({}, { productId: 42 });
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('app-filter-bar')).toBeNull();
      expect(host.querySelector('[data-testid="new-adjustment"]')).toBeNull();
      expect(host.textContent).toContain('relatedTabs.headings.inventoryBalances');
    });
  });
});
