/**
 * Re-exported from the shared domain model — see `domain/models/inventory.model.ts`.
 *
 * `InventoryAdjustmentPayload` is what this feature actually posts
 * (`StoreInventoryAdjustmentRequest`): no `location_id` (the controller
 * resolves the vendor's default location itself) and every `variant_id` must
 * belong to a product this vendor owns — checked twice server-side, answering
 * 404 rather than 403 on a foreign id (anti-enumeration).
 */
export type { InventoryAdjustmentPayload } from '@domain/models/inventory.model';
