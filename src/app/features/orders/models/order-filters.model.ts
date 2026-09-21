import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import {
  FilterSpec,
  ListQuery,
  enumQueryValue,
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
  dateRange: readonly [string, string];
}

export const ORDER_FILTER_SPEC: FilterSpec<OrderFilters> = {
  status: enumQueryValue(OrderStatusValues),
  dateRange: twoElementRangeQueryValue,
};

export type OrderPageQuery = ListQuery<OrderFilters>;
