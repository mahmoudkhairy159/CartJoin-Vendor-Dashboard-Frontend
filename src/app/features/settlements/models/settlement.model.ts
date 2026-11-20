import { SettlementLineType } from '@domain/enums/settlement-line-type';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Payout } from './payout.model';

/**
 * One line of a settlement statement, as seen through the vendor-api surface
 * — `Modules/SettlementPayout/App/Http/Resources/Vendor/Settlement/SettlementLineResource`.
 * Omits internal reconciliation/idempotency context (`source_event_key`,
 * `metadata`) by design.
 */
export interface SettlementLine {
  id: number;
  settlement_id: number;
  currency_id: number;
  source_type: string | null;
  source_id: number | null;
  payout_id?: number | null;
  amount: string;
  line_type: SettlementLineType | null;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  line_type_label: string | null;
  description: string | null;
  effective_at: string | null;
}

/**
 * A settlement statement, as seen through the vendor-api surface —
 * `Modules/SettlementPayout/App/Http/Resources/Vendor/Settlement/SettlementResource`.
 *
 * `lines` and `payouts` are only present on `show` (`whenLoaded`) — a list row
 * never carries either. Read-only: no route on this guard can move a
 * settlement's status.
 */
export interface Settlement {
  id: number;
  vendor_id: number;
  currency_id: number;
  currency?: { id: number; code: string; symbol: string; name: string } | null;
  settlement_number: string;
  period_start: string;
  period_end: string;
  gross_amount: string;
  commission_amount: string;
  net_amount: string;
  carry_forward_amount: string;
  status: SettlementStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  closed_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  /** Loaded on `show` only. */
  lines?: SettlementLine[];
  /** Loaded on `show` only; reuses the same `PayoutResource` as `/payouts`. */
  payouts?: Payout[];
}
