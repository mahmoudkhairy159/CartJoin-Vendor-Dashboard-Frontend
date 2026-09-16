// ---------------------------------------------------------------------------
// HAND-WRITTEN STOPGAP — `gen:types` has not been pointed at the vendor-api
// guard yet (see `core/authorization/permission-keys.ts`). Confirmed against
// `Modules/Review/App/Enums/ProductQuestionStatus.php` (int-backed, 1-indexed).
// ---------------------------------------------------------------------------

/**
 * Lifecycle of a product question. Not settable from the vendor guard at all
 * — `Modules/Review/routes/vendor-api.php` exposes only `POST
 * questions/{question}/answer`, no publish/moderation verb.
 */
export const ProductQuestionStatus = {
  PENDING: 1,
  PUBLISHED: 2,
  HIDDEN: 3,
} as const;

export type ProductQuestionStatus = (typeof ProductQuestionStatus)[keyof typeof ProductQuestionStatus];

export const ProductQuestionStatusValues: readonly ProductQuestionStatus[] =
  Object.values(ProductQuestionStatus);

export function isProductQuestionStatus(value: unknown): value is ProductQuestionStatus {
  return (ProductQuestionStatusValues as readonly unknown[]).includes(value);
}
