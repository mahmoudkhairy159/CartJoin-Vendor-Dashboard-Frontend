import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionStatus } from '@domain/enums/commission-status';
import { MoneyCurrency } from '@domain/models/currency.model';

/**
 * The `whenLoaded` order summary a commission row carries, same shape the
 * Vendor ShipmentResource uses. Absent — not null — when the relation was not
 * eager-loaded; fall back to the bare `order_id`.
 */
export interface CommissionOrderSummary {
  id: number;
  order_number: string;
}

/**
 * A captured commission line, as seen through the vendor-api surface —
 * `Modules/Commission/App/Http/Resources/Vendor/Commission/OrderItemCommissionResource`.
 *
 * **`resolution_trace` is intentionally absent** — the backend never sends it
 * on this guard, because it could disclose another vendor's rule
 * configuration. Only `resolution_source` (which tier of the cascade won) is
 * surfaced. Do not build UI expecting the trace.
 *
 * **`net_after_adjustments` is derived server-side** (`commission_amount` +
 * the sum of every linked adjustment, bcmath-computed) and is present
 * whenever the `adjustments` relation is loaded. The vendor controller
 * eager-loads `adjustments` on both `index` and `show`, so in practice this
 * field is always present on this guard — but it is still typed optional
 * because the resource itself gates it with `whenLoaded()`.
 */
export interface OrderItemCommission {
  id: number;
  order_id: number;
  /** Eager-loaded on index and show — a readable order number, not "#123". */
  order?: CommissionOrderSummary | null;
  order_item_id: number;
  /**
   * The immutable checkout snapshot from `order_items`, so a commission row
   * names the product that earned it instead of "#4711". Eager-loaded on both
   * index and show; `null` only if the order line itself is gone.
   */
  product_id?: number | null;
  product_name?: string | null;
  variant_name?: string | null;
  sku?: string | null;
  vendor_id: number;
  currency_id: number;
  /** `whenLoaded` — absent rather than null when not eager-loaded. */
  currency?: MoneyCurrency | null;
  gross_amount: string;
  commission_base_amount: string;
  commission_amount: string;
  commission_percentage: string | null;
  commission_type: CommissionRuleType | null;
  commission_value: string;
  resolution_source: CommissionResolutionSource | null;
  status: CommissionStatus | null;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  settled_at: string | null;
  created_at: string | null;
  /** Present when `adjustments` is loaded — always true on this guard's index/show. */
  net_after_adjustments?: string;
}

/**
 * One manual/system ledger entry against a commission —
 * `Modules/Commission/App/Http/Resources/Vendor/CommissionAdjustment/CommissionAdjustmentResource`.
 *
 * An adjustment is an immutable ledger entry: there is no show, update or
 * delete route on any guard, vendor included. `amount` is signed — negative
 * gives commission back to the vendor.
 */
export interface CommissionAdjustment {
  id: number;
  vendor_id: number;
  /**
   * What the entry was written against. All four are real nullable columns on
   * `commission_adjustments`; which of them is populated depends on how the
   * entry arose — a refund-driven reversal carries `refund_id` +
   * `order_item_id`, a manual/goodwill entry may carry none of them. Render
   * each link only when its id is present.
   */
  order_id: number | null;
  order_item_id: number | null;
  refund_id: number | null;
  order_item_commission_id: number | null;
  currency_id: number;
  /** `whenLoaded` — absent rather than null when not eager-loaded. */
  currency?: MoneyCurrency | null;
  amount: string;
  type: CommissionAdjustmentType | null;
  type_label: string | null;
  reason: string | null;
  created_at: string | null;
}
