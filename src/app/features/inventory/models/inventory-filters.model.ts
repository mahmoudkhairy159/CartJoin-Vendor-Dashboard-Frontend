import {
  InventoryAdjustmentStatus,
  InventoryAdjustmentStatusValues,
} from '@domain/enums/inventory-adjustment-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `InventoryBalanceController::index` (vendor) whitelists `search`,
 * `variantId`, `locationId`, `lowStock`, `productId` and `dateRange` before
 * merging in the `vendorId`/`tenantId` scope, so the caller can never widen it.
 *
 * `productId` and `dateRange` were implemented by `InventoryBalanceFilter`
 * (`:60`, `:69`) long before the vendor controller whitelisted them — they now
 * reach the query.
 *
 * `variantId`/`locationId` stay plain numeric ids: there is still no
 * vendor-scoped variant lookup or location list endpoint to resolve them
 * against. `productId` is different — a product picker does exist on this
 * guard, but the shared filter bar's `entity` kind is not wired for it here,
 * so it is a numeric id control like its neighbours. Rows now LINK their
 * product, which is the discovery path that was actually missing.
 *
 * `dateRange` (on `created_at`) round-trips through the URL and IS forwarded by
 * `InventoryApiService.listBalances()`, but is deliberately NOT exposed in the
 * filter bar — matching orders and audit logs, because `FilterDefinition` has
 * no date-pair kind yet. A hand-written or bookmarked URL filters correctly.
 */
export interface InventoryFilters {
  variantId: number;
  locationId: number;
  productId: number;
  /** `1` narrows to rows where `is_low_stock` is true; absent shows everything. */
  lowStock: 0 | 1;
  dateRange: readonly [string, string];
}

export const INVENTORY_FILTER_SPEC: FilterSpec<InventoryFilters> = {
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
  productId: positiveIntegerQueryValue,
  lowStock: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type InventoryBalanceListQuery = ListQuery<InventoryFilters>;

/**
 * `InventoryAdjustmentController::index` (vendor) whitelists `search`,
 * `status`, `locationId` and `dateRange`, then merges in the vendor + tenant
 * scope.
 *
 * `dateRange` round-trips through the URL and IS forwarded by
 * `listAdjustments()`, but has no control in the filter bar — the same
 * `FilterDefinition` gap that leaves balances without one.
 */
export interface InventoryAdjustmentFilters {
  status: InventoryAdjustmentStatus;
  locationId: number;
  dateRange: readonly [string, string];
}

export const INVENTORY_ADJUSTMENT_FILTER_SPEC: FilterSpec<InventoryAdjustmentFilters> = {
  status: intEnumQueryValue(InventoryAdjustmentStatusValues),
  locationId: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type InventoryAdjustmentListQuery = ListQuery<InventoryAdjustmentFilters>;
