import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `OrderReturnController::index` (vendor) forwards the request's whole query
 * string into `ReturnRequestFilter::search()`/`status()`/`dateRange()`,
 * merging the vendor's own scope in last so the caller can never widen it.
 *
 * `search` also happens to match the return number, the customer's `reason`/
 * `notes`, the order number, and the customer's own name/email/phone on the
 * backend — but the vendor `ReturnRequestResource` never exposes the
 * customer-authored or PII fields, so this control is documented and labelled
 * as return-number search from this dashboard's point of view.
 *
 * `dateRange` (on `created_at`) round-trips through the URL but is **not
 * exposed** in the filter bar, matching orders' own date-range note: the
 * shared toolbar has no date-pair control yet.
 *
 * `orderId`/`userId`/`refundMethod` also exist on the backend filter but are
 * not surfaced here — a vendor filtering their own return queue by order
 * number already has `search`, and `userId`/`refundMethod` are not fields
 * this dashboard shows anywhere to pick from.
 */
export interface ReturnFilters {
  status: ReturnStatus;
  dateRange: readonly [string, string];
}

export const RETURN_FILTER_SPEC: FilterSpec<ReturnFilters> = {
  status: intEnumQueryValue(ReturnStatusValues),
  dateRange: twoElementRangeQueryValue,
};

export type ReturnPageQuery = ListQuery<ReturnFilters>;
