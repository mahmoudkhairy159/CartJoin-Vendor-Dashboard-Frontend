import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/** Search matches invoice numbers and the seller’s own order numbers. Bookmarks can also narrow the issue date range. */
export interface InvoiceFilters {
  status: InvoiceStatus;
  issuedAtRange: readonly [string, string];
}

export const INVOICE_FILTER_SPEC: FilterSpec<InvoiceFilters> = {
  status: intEnumQueryValue(InvoiceStatusValues),
  issuedAtRange: twoElementRangeQueryValue,
};

export type InvoicePageQuery = ListQuery<InvoiceFilters>;
