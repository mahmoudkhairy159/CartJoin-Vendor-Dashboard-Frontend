import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import { Paginated } from '@core/models/paginated.model';
import { OrderStatus } from '@domain/enums/order-status';
import { Order, OrderStatusPayload } from '@domain/models/order.model';

export interface OrderWriteOptions {
  context?: HttpContext;
}

export interface OrderListQuery {
  page?: number;
  search?: string;
  status?: OrderStatus;
  /**
   * `OrderFilter::productId()` — a `whereHas('items', …)` existence check,
   * applied server-side *after* `listForVendor` merges the vendor/tenant
   * scope in last, so it can only narrow inside this vendor's own orders.
   *
   * This is the key the product detail page injects through
   * `RELATED_LIST_SCOPE`; it stopped at this interface until now, which is
   * why no screen was allowed to present an orders list as product-scoped.
   */
  productId?: number;
  /**
   * `OrderFilter::dateRange()` on `created_at`. Declared in
   * `ORDER_FILTER_SPEC`, so it round-trips through the URL and arrives here
   * from `ListPageController` — it used to stop at this interface and be
   * dropped silently, which made a bookmarked/shared filtered URL return the
   * unfiltered list.
   */
  dateRange?: readonly [string, string];
}

/**
 * ⚠️ **The page size is fixed at 15 and cannot be changed.**
 *
 * `OrderController::index` (vendor) calls `listForVendor(...)` without a page
 * size, and the service's parameter defaults to 15. `per_page` does reach the
 * filter array — the controller forwards `$request->query()` wholesale — but
 * `OrderFilter` has no `perPage` method, so EloquentFilter ignores it.
 *
 * Sending one would therefore be silently useless, and offering a page-size
 * selector would be a control that does nothing.
 */
export const ORDER_PAGE_SIZE = 15;

/**
 * Orders, from `Modules/Order/routes/vendor-api.php`.
 *
 * A vendor admin cannot create, edit or delete an order — a customer places
 * it, and it may include other vendors' items besides this one's. What a
 * vendor admin can do is look at their own slice of it and move it through
 * its lifecycle. Two verbs, two permission keys — no `cancel` and no
 * `add_note` route exist on this guard, unlike the tenant surface.
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'orders';

  list(query: OrderListQuery = {}): Observable<Paginated<Order> | undefined> {
    return this.api.get<Paginated<Order>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        search: query.search,
        status: query.status,
        productId: query.productId,
        ...rangeQueryParams('dateRange', query.dateRange),
      }),
    });
  }

  show(id: number): Observable<Order | undefined> {
    return this.api.get<Order>(`${this.resourcePath}/${id}`);
  }

  /**
   * Moves the order along its lifecycle.
   *
   * An illegal move throws `InvalidOrderStatusTransitionException` server-side
   * — including the vendor-specific rule that this actor may not cancel an
   * order once it has reached `processing`. `ORDER_TRANSITIONS` in the domain
   * model mirrors the map so only legal moves are offered, but a concurrent
   * writer (another vendor staffer, or a payment webhook) can still make one
   * stale between the page loading and the button being pressed; a rejected
   * move surfaces through the global error interceptor.
   *
   * Answers with the updated order, so no refetch is needed.
   */
  updateStatus(
    id: number,
    payload: OrderStatusPayload,
    options: OrderWriteOptions = {},
  ): Observable<Order | undefined> {
    return this.api.put<Order>(`${this.resourcePath}/${id}/status`, payload, options);
  }
}
