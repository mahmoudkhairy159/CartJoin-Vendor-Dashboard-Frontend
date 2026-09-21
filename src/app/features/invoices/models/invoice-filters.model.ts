import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/**
 * `InvoiceController::index` (vendor) forwards the request's whole query
 * string into `InvoiceFilter::search()`/`status()`, merging the vendor's own
 * scope (dual-scoped by `invoice_items.vendor_id` + resolved tenant) in last
 * so the caller can never widen it.
 *
 * ⚠️ Until `InvoiceRepository::listForVendor` was fixed, none of this reached
 * the query at all: the method accepted `$filters` and hardcoded `->latest()`,
 * so the status control and the search box were decorative. They work now.
 *
 * `InvoiceFilter` also has `tenantId`/`invoiceableType`; `tenantId` is the
 * platform-admin oversight narrowing and is irrelevant here (the vendor scope
 * is already on the builder, so passing it can only narrow, never widen).
 *
 * `issuedAtRange` round-trips through the URL and IS forwarded by
 * `InvoicesApiService.list()`, but is deliberately NOT exposed in the filter
 * bar — matching orders' `dateRange`, because `FilterDefinition` has no
 * date-pair kind yet. A hand-written or bookmarked URL filters correctly.
 */
export interface InvoiceFilters {
  status: InvoiceStatus;
  issuedAtRange: readonly [string, string];
}

export const INVOICE_FILTER_SPEC: FilterSpec<InvoiceFilters> = {
  status: intEnumQueryValue(InvoiceStatusValues),
  issuedAtRange: twoElementRangeQueryValue,
};

export type InvoicePageQuery = ListQuery<InvoiceFilters>;
