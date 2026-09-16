import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionStatus } from '@domain/enums/commission-status';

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
  order_item_id: number;
  vendor_id: number;
  currency_id: number;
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
  order_item_id: number;
  currency_id: number;
  amount: string;
  type: CommissionAdjustmentType | null;
  type_label: string | null;
  reason: string | null;
  created_at: string | null;
}
