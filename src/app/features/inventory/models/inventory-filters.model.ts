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
 * These balance filters still use numeric ids. The adjustment form uses the
 * vendor-scoped variant lookup, but the shared filter bar's `entity` kind is
 * not wired for variants or products here. Rows link their product.
 *
 * `productId` also doubles as the immutable `RELATED_LIST_SCOPE` key a product
 * detail page would inject to embed this list scoped to one product. The scope
 * is applied **server-side** (the vendor controller whitelists `productId`
 * before merging its own `vendorId`/`tenantId` in last, so a caller can only
 * narrow), `InventoryApiService.listBalances()` forwards it, and
 * `InventoryBalanceListComponent` reads `RELATED_LIST_SCOPE` into
 * `ListPageController`'s `fixedFilters` — so an embedded balances list is
 * pinned to its host product and a `?productId=` in the URL cannot loosen it.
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

/** Search matches product/variant names and SKUs on `GET inventory/variants`. */
export interface InventoryVariantListQuery {
  search?: string;
  page?: number;
  per_page?: number;
}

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
