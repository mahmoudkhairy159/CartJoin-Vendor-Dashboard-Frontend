/**
 * `Modules/Payment/App/Http/Resources/Vendor/Payment/PaymentResource` — the
 * shape embedded on the vendor order show response (`Order.payments`).
 *
 * **Gateway-identifier redacted by construction.** The vendor resource never
 * serializes `payment_intent_id`, `provider_transaction_id`, `metadata` or
 * `has_proof` — those are platform-side reconciliation data. Do not add them
 * back; there is no field to render.
 *
 * There is no vendor payments route: this shape only arrives via the order
 * embed (`whenLoaded('payments')` on `GET /orders/{id}`).
 */
export interface VendorPayment {
  id: number;
  order_id: number | null;
  /** Checkout payments charge the umbrella invoice (`order_id` may be null). */
  invoice_id: number | null;
  /** Gateway provider key (e.g. `cod`, `bank_transfer`). */
  provider: string | null;
  amount: string;
  currency_id: number | null;
  /** `whenLoaded` — absent unless the embed eager-loaded it. */
  currency?: { id: number; name: string | null; code: string | null; symbol: string | null } | null;
  status: string | null;
  refunded_amount: string;
  paid_at: string | null;
  refunded_at: string | null;
  created_at: string | null;
}
