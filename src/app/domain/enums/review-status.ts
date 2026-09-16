// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — `gen:types` has not been pointed at the vendor-api
// guard yet (see `core/authorization/permission-keys.ts`). Confirmed against
// `Modules/Review/App/Enums/ReviewStatus.php` (int-backed, 1-indexed).
// ---------------------------------------------------------------------------

/**
 * Lifecycle of a customer review. Read-only on the vendor guard — nothing on
 * `Modules/Review/routes/vendor-api.php` can move `reviews.status`; approval/
 * rejection is Tenant-Admin-only.
 */
export const ReviewStatus = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
  HIDDEN: 4,
} as const;

export type ReviewStatus = (typeof ReviewStatus)[keyof typeof ReviewStatus];

export const ReviewStatusValues: readonly ReviewStatus[] = Object.values(ReviewStatus);

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return (ReviewStatusValues as readonly unknown[]).includes(value);
}
