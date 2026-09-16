import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Inventory/config/vendor_acl.php`, confirmed against
 * `InventoryBalanceController`/`InventoryAdjustmentController`'s
 * `vendorPermission:` middleware:
 *
 * ```php
 * vendorPermission:inventory.balances.show      -> BalanceController::index
 * vendorPermission:inventory.adjustments.create -> AdjustmentController::store
 * ```
 *
 * Balances are list-only and adjustments are create-only on this guard — no
 * show/update/delete route exists for either resource, so there is nothing
 * else to gate.
 */
export const INVENTORY_PERMISSIONS = {
  balancesShow: 'inventory.balances.show',
  adjustmentsCreate: 'inventory.adjustments.create',
} as const satisfies Record<string, PermissionKey>;
