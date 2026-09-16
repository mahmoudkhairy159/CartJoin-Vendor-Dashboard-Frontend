// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — see `settlement-status.ts` for context. Confirmed
// against `Modules/SettlementPayout/App/Enums/PayoutStatus.php` (int-backed).
// ---------------------------------------------------------------------------

/**
 * Lifecycle of a manual Payout. Read-only on the vendor guard — no route can
 * move a payout's status here.
 *
 *  PENDING    — created, awaiting processing
 *  PROCESSING — finance marked the transfer as in-flight
 *  HELD       — platform/tenant hold; release returns to PENDING
 *  PAID       — terminal; transfer evidence recorded
 *  FAILED     — transfer failed; retry returns to PENDING
 *  CANCELLED  — terminal; voided
 */
export const PayoutStatus = {
  PENDING: 1,
  PROCESSING: 2,
  HELD: 3,
  PAID: 4,
  FAILED: 5,
  CANCELLED: 6,
} as const;

export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];

export const PayoutStatusValues: readonly PayoutStatus[] = Object.values(PayoutStatus);

export function isPayoutStatus(value: unknown): value is PayoutStatus {
  return (PayoutStatusValues as readonly unknown[]).includes(value);
}
