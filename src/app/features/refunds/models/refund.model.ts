import { MoneyCurrency } from '@domain/models/currency.model';
import { RefundStatus } from '@domain/enums/refund-status';

/**
 * A refund, as seen through the vendor-api surface —
 * `Modules/Refund/App/Http/Resources/Vendor/Refund/RefundResource`.
 *
 * **`amount` is the whole order's refund, spanning every vendor on a
 * multi-vendor order — never present this as "your amount."** `vendor_amount`
 * (present only when `items` are loaded) is this vendor's own share,
 * including tax, computed server-side via bcmath — that is the number to
 * show prominently.
 *
 * **No gateway/dispute internals.** No `reason`, `failure_reason`, or
 * `provider_refund_id` — a structural omission, not conditional redaction.
 * The settlement BOOKING context (`settlement_reference`,
 * `verified_non_execution_at`, `has_settlement_proof`) is different: it is
 * exactly what a vendor needs to reconcile a refund against their
 * settlement statement, so the hardened payload carries it read-only.
 */
export interface RefundItem {
  order_item_id: number;
  /**
   * Product snapshot taken at checkout, read off `order_items` — immutable, so
   * a renamed or deleted product still shows what was actually refunded.
   *
   * Nullable rather than optional: `Vendor/Refund/RefundResource` always emits
   * these four keys, and they are `null` when the `orderItem` relation was not
   * loaded or the order line has since been removed.
   */
  product_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  quantity: number;
  amount: string;
  tax_amount: string;
}

export interface Refund {
  id: number;
  tenant_id: number;
  order_id: number;
  payment_id: number;
  /** Readable references included on both the vendor list and show payloads. */
  order_number: string | null;
  payment_reference: string | null;
  /** The whole order's refund amount — spans all vendors, never just this one. */
  amount: string;
  currency_id: number | null;
  /**
   * Eager-loaded on the vendor list and show — lets every money figure on
   * this surface render with its code and the currency's own fraction digits
   * instead of a bare number.
   */
  currency?: MoneyCurrency | null;
  status: RefundStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  settled_at: string | null;
  /**
   * Settlement reconciliation context (read-only): the settlement reference
   * this refund was booked under, when non-execution was verified (a failed
   * refund proven never to have left the platform), and whether settlement
   * proof evidence is on file.
   */
  settlement_reference: string | null;
  verified_non_execution_at: string | null;
  has_settlement_proof: boolean;
  /**
   * This vendor's own share of the refund (their lines' `amount + tax_amount`,
   * bcmath-summed server-side). Present only when `items` are loaded — the
   * number to surface prominently, unlike `amount`.
   */
  vendor_amount?: string;
  /** Loaded on show, already vendor-scoped. */
  items?: RefundItem[];
  created_at: string | null;
  updated_at: string | null;
}
