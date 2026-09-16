/**
 * Re-exported from `commission.model.ts` for callers that only need the
 * adjustment shape (mirrors the plan's requested file split — the two types
 * are declared together because `net_after_adjustments` on the commission
 * documents the relationship between them).
 */
export type { CommissionAdjustment } from './commission.model';
