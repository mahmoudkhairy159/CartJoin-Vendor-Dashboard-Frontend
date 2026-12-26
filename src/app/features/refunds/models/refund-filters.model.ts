import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/** Search matches order numbers. The creation date range is available through the URL. */
export interface RefundFilters {
  status: RefundStatus;
  dateRange: readonly [string, string];
  /** Parent scope supplied by the related list. The server checks ownership. */
  orderId?: number;
}

export const REFUND_FILTER_SPEC: FilterSpec<RefundFilters> = {
  status: intEnumQueryValue(RefundStatusValues),
  orderId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type RefundPageQuery = ListQuery<RefundFilters>;
