import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';

/** Search matches return and order numbers. The creation date range is available through the URL. */
export interface ReturnFilters {
  status: ReturnStatus;
  dateRange: readonly [string, string];
  /** Parent scope supplied by the related list. The server checks ownership. */
  orderId?: number;
}

export const RETURN_FILTER_SPEC: FilterSpec<ReturnFilters> = {
  status: intEnumQueryValue(ReturnStatusValues),
  orderId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ReturnPageQuery = ListQuery<ReturnFilters>;
