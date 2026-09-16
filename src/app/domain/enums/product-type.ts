// ---------------------------------------------------------------------------
// Hand-written for Phase 1 (see plan §6) — mirrors
// `Modules/Product/App/Enums/ProductType.php` (backed by int).
// ---------------------------------------------------------------------------

export const ProductType = {
  SIMPLE: 1,
  VARIABLE: 2,
} as const;

export type ProductType = (typeof ProductType)[keyof typeof ProductType];

export const ProductTypeValues: readonly ProductType[] = Object.values(ProductType);

export function isProductType(value: unknown): value is ProductType {
  return (ProductTypeValues as readonly unknown[]).includes(value);
}
