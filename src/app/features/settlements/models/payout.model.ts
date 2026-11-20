import { PayoutStatus } from '@domain/enums/payout-status';
import { MoneyCurrency } from '@domain/models/currency.model';

/**
 * A payout, as seen through the vendor-api surface —
 * `Modules/SettlementPayout/App/Http/Resources/Vendor/Payout/PayoutResource`.
 *
 * `destination_snapshot` is a pre-masked object recorded at payout time
 * (`{provider, holder: '****', reference: masked}`, confirmed against the
 * admin-facing documentation of the identical resource shape) — render it
 * read-only, never as raw JSON, and never offer an edit affordance. Its exact
 * key set is not contractually fixed (it is a free-form `array` cast on the
 * `Payout` model), so a renderer should iterate whatever keys are present
 * rather than hardcoding a fixed field list.
 *
 * Read-only: no route on this guard can move a payout's status.
 */
export interface Payout {
  id: number;
  vendor_id: number;
  settlement_id: number;
  /**
   * Eager-loaded on index and show — the payout number's parent settlement,
   * so the detail page labels the link with a readable reference ("SETTLE-…")
   * instead of "#1".
   */
  settlement?: { id: number; settlement_number: string } | null;
  payout_number: string;
  currency_id: number;
  /** `whenLoaded` — absent when the relation was not eager-loaded. */
  currency?: MoneyCurrency | null;
  /** Pre-masked destination data; render as a read-only key-value list. */
  destination_snapshot: Record<string, string | number | null> | string | null;
  amount: string;
  provider: string | null;
  /**
   * The provider's reference for the transfer — what a vendor matches against
   * the deposit on their bank statement. Identifies the transfer, not the
   * destination account, so it does not weaken the destination masking above.
   * Nullable: it only exists once the provider has actually transferred.
   */
  transfer_reference: string | null;
  status: PayoutStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  available_at?: string | null;
  transferred_at: string | null;
  paid_at: string | null;
}

export interface VendorPayoutBalance {
  currency_id: number;
  payable: string;
  receivable: string;
  pending_payouts: string;
  held_payouts: string;
  paid_payouts: string;
  available_to_payout: string;
}
