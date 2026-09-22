import { CommissionAdjustmentType, CommissionAdjustmentTypeValues } from '@domain/enums/commission-adjustment-type';
import { CommissionStatus, CommissionStatusValues } from '@domain/enums/commission-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `CommissionController::index` (vendor) forwards the whole query string into
 * `OrderItemCommissionFilter`, merging the vendor's own scope in last so the
 * caller can never widen it. The filter class also has `orderId`,
 * `orderItemId`, `currencyId`, `resolutionSource`, `amountRange` and
 * `dateRange`, but — matching Refunds' own minimalism on this dashboard —
 * only `status` is surfaced in the toolbar; `search` has no backing filter
 * method on this resource at all (the vendor scope is already the whole
 * query), so no search control is offered either.
 */
export interface CommissionFilters {
  status: CommissionStatus;
  /**
   * Server-verified parent scope for related tabs
   * (`OrderItemCommissionFilter::orderId()`). Not surfaced in the toolbar —
   * only `RELATED_LIST_SCOPE` sets it.
   */
  orderId?: number;
}

export const COMMISSION_FILTER_SPEC: FilterSpec<CommissionFilters> = {
  status: intEnumQueryValue(CommissionStatusValues),
  orderId: positiveIntegerQueryValue,
};

export type CommissionPageQuery = ListQuery<CommissionFilters>;

/**
 * `CommissionAdjustmentController::index` (vendor) forwards the whole query
 * string into `CommissionAdjustmentFilter`. `orderItemCommissionId` is the key
 * the commission-detail page's embedded table scopes by (note the casing —
 * NOT `commissionId`). The standalone unscoped list surfaces only `type` in
 * its toolbar.
 */
export interface CommissionAdjustmentFilters {
  type: CommissionAdjustmentType;
  orderItemCommissionId: number;
}

export const COMMISSION_ADJUSTMENT_FILTER_SPEC: FilterSpec<CommissionAdjustmentFilters> = {
  type: intEnumQueryValue(CommissionAdjustmentTypeValues),
  orderItemCommissionId: positiveIntegerQueryValue,
};

export type CommissionAdjustmentPageQuery = ListQuery<CommissionAdjustmentFilters>;
