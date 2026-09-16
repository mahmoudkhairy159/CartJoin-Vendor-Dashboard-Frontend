// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — `gen:types` has not been pointed at the vendor-api
// guard yet (see `core/authorization/permission-keys.ts`). Confirmed against
// `Modules/SettlementPayout/App/Enums/SettlementStatus.php` (int-backed).
// ---------------------------------------------------------------------------

/**
 * Lifecycle of a Settlement statement. Read-only on the vendor guard — no
 * route can move a settlement's status here.
 *
 *  GENERATING     — period locked, lines being written (transient)
 *  CLOSED         — immutable statement ready for review/approval
 *  APPROVED       — finance-approved; payout created/creating
 *  PAYOUT_PENDING — approved, payout exists but not yet paid
 *  PAID           — terminal; a paid payout exists
 *  DISPUTED       — under dispute; resolution returns to CLOSED
 *  FAILED         — generation failed; no partial closed statement remains
 */
export const SettlementStatus = {
  GENERATING: 1,
  CLOSED: 2,
  APPROVED: 3,
  PAYOUT_PENDING: 4,
  PAID: 5,
  DISPUTED: 6,
  FAILED: 7,
} as const;

export type SettlementStatus = (typeof SettlementStatus)[keyof typeof SettlementStatus];

export const SettlementStatusValues: readonly SettlementStatus[] = Object.values(SettlementStatus);

export function isSettlementStatus(value: unknown): value is SettlementStatus {
  return (SettlementStatusValues as readonly unknown[]).includes(value);
}
