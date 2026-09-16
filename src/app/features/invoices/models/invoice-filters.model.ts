import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import { FilterSpec, ListQuery, intEnumQueryValue } from '@shared/utils/list-query';

/**
 * `InvoiceController::index` (vendor) forwards the request's whole query
 * string into `InvoiceFilter::search()`/`status()`, merging the vendor's own
 * scope (dual-scoped by `invoice_items.vendor_id` + resolved tenant) in last
 * so the caller can never widen it.
 *
 * `InvoiceFilter` also has `tenantId`/`invoiceableType`/`issuedAtRange`, but
 * `tenantId` is the platform-admin oversight narrowing (irrelevant here — the
 * vendor guard already scopes by the resolved tenant), and there is no
 * date-pair control in the shared filter bar yet to surface `issuedAtRange`.
 */
export interface InvoiceFilters {
  status: InvoiceStatus;
}

export const INVOICE_FILTER_SPEC: FilterSpec<InvoiceFilters> = {
  status: intEnumQueryValue(InvoiceStatusValues),
};

export type InvoicePageQuery = ListQuery<InvoiceFilters>;
