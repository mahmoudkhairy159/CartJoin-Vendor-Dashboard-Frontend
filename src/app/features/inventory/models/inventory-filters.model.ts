import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `InventoryBalance::filter()` (vendor surface) whitelists `search`,
 * `variantId`, `locationId` and `lowStock` before the controller merges in the
 * `vendorId`/`tenantId` scope — see `InventoryBalanceController::index`.
 *
 * Neither `variantId` nor `locationId` has a resolvable-name picker on this
 * guard: there is no vendor-scoped variant lookup or location list endpoint
 * (`Modules/Inventory/routes/vendor-api.php` registers only the balance index
 * and the adjustment store route), so both stay plain numeric ids — the same
 * choice already made for vendor address country/state/city ids.
 */
export interface InventoryFilters {
  variantId: number;
  locationId: number;
  /** `1` narrows to rows where `is_low_stock` is true; absent shows everything. */
  lowStock: 0 | 1;
}

export const INVENTORY_FILTER_SPEC: FilterSpec<InventoryFilters> = {
  variantId: positiveIntegerQueryValue,
  locationId: positiveIntegerQueryValue,
  lowStock: zeroOrOneQueryValue,
};

export type InventoryBalanceListQuery = ListQuery<InventoryFilters>;
