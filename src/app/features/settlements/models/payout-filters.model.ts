import { PayoutStatus, PayoutStatusValues } from '@domain/enums/payout-status';
import { FilterSpec, ListQuery, intEnumQueryValue, positiveIntegerQueryValue } from '@shared/utils/list-query';

/**
 * `PayoutFilter` (`Modules/SettlementPayout/App/Filters/PayoutFilter.php`)
 * forwards the vendor's query string, merging the vendor's own scope in last.
 */
export interface PayoutFilters {
  status: PayoutStatus;
  settlementId: number;
}

export const PAYOUT_FILTER_SPEC: FilterSpec<PayoutFilters> = {
  status: intEnumQueryValue(PayoutStatusValues),
  settlementId: positiveIntegerQueryValue,
};

export type PayoutPageQuery = ListQuery<PayoutFilters>;
