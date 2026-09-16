// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — see `settlement-status.ts` for context. Confirmed
// against `Modules/SettlementPayout/App/Enums/SettlementLineType.php`
// (int-backed).
// ---------------------------------------------------------------------------

/**
 * Kind of financial effect recorded on a settlement line.
 *
 * Vendor credits (positive amount): SALE, MANUAL_ADJUSTMENT, CARRY_FORWARD.
 * Deductions (negative amount): COMMISSION, REFUND, RETURN, CHARGEBACK, FEE.
 */
export const SettlementLineType = {
  SALE: 1,
  COMMISSION: 2,
  REFUND: 3,
  RETURN: 4,
  CHARGEBACK: 5,
  FEE: 6,
  MANUAL_ADJUSTMENT: 7,
  CARRY_FORWARD: 8,
} as const;

export type SettlementLineType = (typeof SettlementLineType)[keyof typeof SettlementLineType];

export const SettlementLineTypeValues: readonly SettlementLineType[] =
  Object.values(SettlementLineType);

export function isSettlementLineType(value: unknown): value is SettlementLineType {
  return (SettlementLineTypeValues as readonly unknown[]).includes(value);
}
