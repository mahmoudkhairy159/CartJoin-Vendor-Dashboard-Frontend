import { InventoryAdjustmentStatus } from '@domain/enums/inventory-adjustment-status';

/** The API translates the adjustment status label into the request locale. */
export interface EnumRef<TValue extends number> {
  value: TValue;
  label: string;
}

// ---------------------------------------------------------------------------
// Variant lookup
// ---------------------------------------------------------------------------

/** Vendor-scoped catalogue identity, including variants with no balance yet. */
export interface InventoryVariant {
  variant_id: number;
  product_id: number;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
}

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

/**
 * How much of one variant sits at one location. `InventoryBalanceResource`.
 *
 * Read-only: nothing writes a balance directly. Stock changes by posting an
 * adjustment, which the backend applies.
 */
export interface InventoryBalance {
  id: number;
  variant_id: number;
  /**
   * Product identity, denormalised onto the row by the vendor resource
   * (`Vendor/InventoryBalance/InventoryBalanceResource`), which eager-loads
   * `variant.product.translations`. Before it did, a stock row could only
   * render "#12 / #3" — the bare variant and location ids.
   *
   * `product_id` is what `app-entity-link type="product"` routes on; the two
   * names are already resolved in the request's locale. All four are null
   * when the variant row is missing (an orphaned balance), never absent.
   */
  product_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  location_id: number;
  /**
   * Denormalised location identity (vendor resource emits it alongside the
   * product fields; the admin resource ships `location_label`). Either may
   * be null when the location row is missing — render the bare id then.
   */
  location_name: string | null;
  location_code: string | null;
  on_hand: number;
  reserved: number;
  /** Derived server-side as `on_hand - reserved`. Never recompute client-side. */
  available: number;
  low_stock_threshold: number | null;
  /** Server-side `(on_hand - reserved) <= low_stock_threshold`, only when a threshold is set. */
  is_low_stock: boolean;
  created_at: string | null;
  updated_at: string | null;
}

// ---------------------------------------------------------------------------
// Adjustments
// ---------------------------------------------------------------------------

/** One line of an adjustment. `InventoryAdjustmentItemResource`. */
export interface InventoryAdjustmentItem {
  id: number;
  variant_id: number;
  /** What the balance was before this line was applied. */
  quantity_before: number;
  /** Signed. Negative writes stock off; zero is rejected. */
  quantity_change: number;
  quantity_after: number;
}

/**
 * A deliberate correction to stock. `InventoryAdjustmentResource`.
 *
 * There is no update and no delete route: an adjustment is a record of
 * something that happened, so a mistake is corrected by posting the opposite
 * adjustment rather than editing this one.
 */
export interface InventoryAdjustment {
  id: number;
  /**
   * Absent on the vendor surface — `Vendor/InventoryAdjustment/InventoryAdjustmentResource`
   * omits it, since that guard is already single-workspace via `X-Tenant-ID`.
   */
  tenant_id?: number;
  location_id: number;
  reason: string;
  notes: string | null;
  status: EnumRef<InventoryAdjustmentStatus>;
  /** Loaded on both index and show. */
  items?: InventoryAdjustmentItem[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreInventoryAdjustmentRequest`.
 *
 * **No `location_id`.** The controller resolves the store's default location
 * itself, so there is nothing to pick and no picker is rendered.
 *
 * Every `variant_id` must belong to the acting store. The backend checks this
 * twice, once in the request rules and once in the controller, and answers 404
 * rather than 403 so a foreign variant is indistinguishable from a missing one.
 */
export interface InventoryAdjustmentPayload {
  reason: string;
  notes?: string | null;
  items: readonly { variant_id: number; quantity_change: number }[];
}
