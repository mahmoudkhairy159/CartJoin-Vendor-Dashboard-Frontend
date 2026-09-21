import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Order } from '@domain/models/order.model';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrdersApiService } from '../../services/orders-api.service';
import { OrderListComponent } from './order-list.component';

describe('OrderListComponent', () => {
  const api = { list: vi.fn() };

  const emptyPage = (): Paginated<Order> => ({
    items: [],
    pagination: { total: 0, per_page: 15, current_page: 1, last_page: 1, from: null, to: null },
  });

  const build = async (
    params: Record<string, string> = {},
    scope?: Readonly<Record<string, number>>,
  ): Promise<ComponentFixture<OrderListComponent>> => {
    const queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [OrderListComponent],
        providers: [
          provideRouter([{ path: 'orders', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: OrdersApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
          ...(scope ? [{ provide: RELATED_LIST_SCOPE, useValue: scope }] : []),
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(OrderListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
    api.list.mockReturnValue(of(emptyPage()));
  });

  it('sends no product scope when it is the standalone page', async () => {
    await build();

    expect(api.list).toHaveBeenCalledWith({});
  });

  describe('embedded under RELATED_LIST_SCOPE', () => {
    // The whole point of the product-detail Orders tab: without this the tab
    // would render the vendor's ENTIRE order list under one product's name.
    it('sends the injected product scope on the request', async () => {
      await build({}, { productId: 42 });

      expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
    });

    // `fixedFilters` are re-applied over the URL query on every request, so a
    // hand-written or stale `?productId=` cannot point the embedded list at
    // another product.
    it('cannot be overridden by a URL query param', async () => {
      await build({ productId: '7' }, { productId: 42 });

      expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ productId: 42 }));
      expect(api.list).not.toHaveBeenCalledWith(expect.objectContaining({ productId: 7 }));
    });

    it('hides the standalone page title and filter bar', async () => {
      const fixture = await build({}, { productId: 42 });
      const host: HTMLElement = fixture.nativeElement;

      expect(host.querySelector('app-filter-bar')).toBeNull();
      expect(host.textContent).toContain('relatedTabs.headings.orders');
      expect(host.textContent).not.toContain('orders.list.title');
    });
  });
});
