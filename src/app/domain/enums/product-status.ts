// ---------------------------------------------------------------------------
// Hand-written for Phase 1 (see plan §6) — mirrors
// `Modules/Product/App/Enums/ProductStatus.php` (backed by int). Shared by the
// tenant and vendor surfaces; only the vendor surface's ability to *set* it is
// restricted (StoreProductRequest / UpdateProductRequest mark `status`
// `prohibited` — a vendor moves a draft to `UNDER_REVIEW` only via
// `POST .../submit-for-review`).
// ---------------------------------------------------------------------------

export const ProductStatus = {
  DRAFT: 1,
  ACTIVE: 2,
  INACTIVE: 3,
  ARCHIVED: 4,
  UNDER_REVIEW: 5,
} as const;

export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const ProductStatusValues: readonly ProductStatus[] = Object.values(ProductStatus);

export function isProductStatus(value: unknown): value is ProductStatus {
  return (ProductStatusValues as readonly unknown[]).includes(value);
}
