import { ProductPriceType } from '@domain/enums/product-price-type';

/** `variant` is only present when the endpoint eager-loads it (index/show both do — `showWith()`/`indexWith()` both return `['variant']`). */
export interface ProductPriceVariantSummary {
  id: number;
  sku: string | null;
}

/**
 * `Modules\Pricing\App\resources\Vendor\ProductPrice\ProductPriceResource`
 * (`Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Pricing`) — the
 * **vendor** surface. Deliberately hand-written and kept separate from the
 * generated `@domain/models/pricing.model.ts`, which mirrors the *tenant*
 * surface's `Tenant/ProductPrice/ProductPriceResource` instead: that shape
 * carries a `tenant_id` field and a nullable `vendor_id` (always null on the
 * tenant guard) that the vendor resource does not have — confirmed by reading
 * both `toArray()` methods directly rather than assumed.
 *
 * `price` is a decimal **string** (`(string) $this->price`, `DECIMAL(10,2)`
 * cast) — never routed through `Number()` (CLAUDE.md hard rule 6). `is_active`
 * is a derived, read-only accessor (`getIsActiveAttribute()`): true whenever
 * `now()` falls inside `[start_at, end_at]`, treating a null bound as
 * open-ended. It is never sent back on a write.
 */
export interface ProductPrice {
  id: number;
  variant_id: number;
  vendor_id: number;
  type: ProductPriceType;
  type_label?: string;
  price: string;
  min_quantity: number;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
  variant?: ProductPriceVariantSummary;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `StoreProductPriceRequest` (vendor surface) — `variant_id` and `type` are
 * required, `price` is a `numeric|min:0|decimal:0,2` string, `min_quantity` is
 * a positive integer, and `end_at` must be `after_or_equal:start_at` when both
 * are present. `vendor_id`/`tenant_id` are always stamped server-side from the
 * authenticated guard, never accepted from the body.
 */
export interface ProductPriceCreatePayload {
  variant_id: number;
  type: ProductPriceType;
  price: string;
  min_quantity: number;
  start_at?: string | null;
  end_at?: string | null;
}

/** `UpdateProductPriceRequest` — identical rule set, every field `sometimes`. */
export type ProductPriceUpdatePayload = Partial<ProductPriceCreatePayload>;
