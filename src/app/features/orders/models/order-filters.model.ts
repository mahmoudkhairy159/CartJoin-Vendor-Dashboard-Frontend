import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `OrderController::index` (vendor) forwards the request's whole query string
 * into `OrderFilter::search()`/`status()`/`dateRange()`, merging the vendor's
 * own `vendorId`/`tenantId` scope in last so the caller can never widen it.
 *
 * `search` matches **order number or buyer name only**, from this dashboard's
 * point of view. `OrderFilter::search()` also happens to check the buyer's
 * email/phone on the backend, but the vendor `OrderResource` never exposes
 * either field — there is nothing to show or copy from an email/phone match,
 * so this control is documented and labelled as order-number/buyer-name
 * search, not as a general contact-detail search.
 *
 * `dateRange` (on `placed_at`'s underlying `created_at` column) round-trips
 * through the URL and **is forwarded to the request** by
 * `OrdersApiService.list()`. It is still **not exposed** in the filter bar —
 * matching every other list on this dashboard, e.g. audit logs — because the
 * shared toolbar has no date-pair control yet (only `select`/`entity`/`text`
 * kinds); wire it up once `FilterDefinition` grows a date-range kind. Until
 * then a hand-written or bookmarked URL still filters correctly, which it did
 * not while the value stopped at `OrderListQuery`.
 *
 * Nothing is sortable — `listForVendor` paginates the filtered query and
 * never reads `sortBy`/`sortDirection`.
 */
export interface OrderFilters {
  status: OrderStatus;
  /**
   * `OrderFilter::productId()` (`Modules/Order/App/Filters/OrderFilter.php:79`)
   * — a `whereHas('items', fn ($q) => $q->where('product_id', …))` existence
   * check, applied **server-side**.
   *
   * It reaches the query on this guard: `OrderController::index` forwards
   * `$request->query()` whole into `OrderService::listForVendor`, which
   * `array_merge`s `tenantId`/`vendorId` in **last**, so a caller-supplied
   * `productId` can only narrow inside the vendor's own scope.
   *
   * Narrowing only, and only over *which orders are listed*: the response's
   * `items[]` stay constrained to this vendor's own lines by the eager-load
   * (`'items' => fn ($q) => $q->where('vendor_id', $vendorId)`), NOT to the
   * filtered product — a matched order still shows the vendor's other lines
   * on it, which is the correct reading of "orders containing this product".
   *
   * No filter-bar control: it is a relationship scope key a product detail
   * page supplies through `RELATED_LIST_SCOPE`, not a hand-picked filter.
   *
   * `OrdersApiService.list()` forwards it (it enumerates its query keys
   * explicitly, so the key used to stop at the request boundary), and
   * `OrderListComponent` pins it through `ListPageController`'s
   * `fixedFilters` when embedded — the two halves a product-scoped orders
   * tab needs in order not to render the vendor's entire order list under a
   * product's name.
   */
  productId: number;
  dateRange: readonly [string, string];
}

export const ORDER_FILTER_SPEC: FilterSpec<OrderFilters> = {
  status: enumQueryValue(OrderStatusValues),
  productId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type OrderPageQuery = ListQuery<OrderFilters>;
