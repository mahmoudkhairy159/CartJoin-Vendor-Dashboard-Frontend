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

/** Rate terms captured with this commission line. */
export interface CommissionRateSnapshot {
  type: CommissionRuleType;
  value: string;
  currency_id: number | null;
  fixed_amount: string | null;
  minimum_amount: string | null;
  effective_from: string | null;
  effective_until: string | null;
  as_of: string | null;
}

/**
 * A captured commission line, as seen through the vendor-api surface —
 * `Modules/Commission/App/Http/Resources/Vendor/Commission/OrderItemCommissionResource`.
 *
 * The vendor resource exposes the winning `resolution_source` and the
 * captured rate terms for this line. The full resolution trace stays internal.
 *
 * Net fee uses only matched automatic fee reversals. Explicit null or an
 * incomplete summary is unknown, never the original fee or a zero balance.
 * Signed manual vendor balance effects are a separate projection.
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
  rate_snapshot?: CommissionRateSnapshot | null;
  resolution_source: CommissionResolutionSource | null;
  status: CommissionStatus | null;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  settled_at: string | null;
  created_at: string | null;
  /** Present when `adjustments` is loaded — always true on this guard's index/show. */
  net_after_adjustments?: string | null;
  fee_summary_complete?: boolean;
  manual_vendor_adjustments?: string;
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
