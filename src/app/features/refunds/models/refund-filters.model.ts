import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `RefundController::index` (vendor) forwards the request's whole query
 * string into `RefundFilter::search()`/`status()`/`dateRange()`, merging the
 * vendor's own scope in last so the caller can never widen it.
 *
 * `search` also happens to match `provider_refund_id`/`reason`/
 * `failure_reason` on the backend, but the vendor `RefundResource` never
 * exposes any of those gateway-internal fields — so, matching Orders' own
 * note, this control is documented as an order-number search from this
 * dashboard's point of view.
 *
 * `dateRange` round-trips through the URL but is **not exposed** in the
 * filter bar — the shared toolbar has no date-pair control yet.
 *
 * `orderId`/`paymentId` also exist on the backend filter but are not
 * surfaced here — a vendor filtering their own refund queue by order number
 * already has `search`.
 */
export interface RefundFilters {
  status: RefundStatus;
  dateRange: readonly [string, string];
  /**
   * Server-verified parent scope for related tabs (`RefundFilter::orderId()`).
   * Not surfaced in the toolbar — only `RELATED_LIST_SCOPE` sets it.
   */
  orderId?: number;
}

export const REFUND_FILTER_SPEC: FilterSpec<RefundFilters> = {
  status: intEnumQueryValue(RefundStatusValues),
  orderId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type RefundPageQuery = ListQuery<RefundFilters>;
