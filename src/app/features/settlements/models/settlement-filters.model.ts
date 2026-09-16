import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import { FilterSpec, ListQuery, intEnumQueryValue, positiveIntegerQueryValue } from '@shared/utils/list-query';

/**
 * `SettlementFilter` (`Modules/SettlementPayout/App/Filters/SettlementFilter.php`)
 * forwards the vendor's query string, merging the vendor's own scope in last so
 * the caller can never widen it. `currencyId` rides the URL for shareability
 * even though a vendor rarely has more than a couple of settlement currencies.
 */
export interface SettlementFilters {
  status: SettlementStatus;
  currencyId: number;
}

export const SETTLEMENT_FILTER_SPEC: FilterSpec<SettlementFilters> = {
  status: intEnumQueryValue(SettlementStatusValues),
  currencyId: positiveIntegerQueryValue,
};

export type SettlementPageQuery = ListQuery<SettlementFilters>;
