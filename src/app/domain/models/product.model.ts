import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslationMap } from '@shared/utils/translations';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';

/**
 * `ProductTranslation` fields — `Modules/Product/App/Models/Product.php`
 * `$translatedAttributes`, all six of which `StoreProductRequest` validates
 * per locale (`UpdateProductRequest` validates only `name`/`slug`/`description`
 * as `sometimes`, but accepts the same shape).
 */
export interface ProductTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
  short_description: string | null;
  meta_title: string | null;
  meta_description: string | null;
}

export type ProductTranslations = TranslationMap<ProductTranslationFields>;

export interface ProductBrandSummary {
  id: number;
  name: string;
}

/** `pivot.is_primary` marks the category that drives `products.category` column text. */
export interface ProductCategorySummary {
  id: number;
  name: string | null;
  pivot: { is_primary: boolean };
}

/**
 * Read-only. There is no vendor-api route to add, replace or reorder images —
 * `Modules/Product/routes/vendor-api.php` exposes only the five CRUD verbs
 * plus `submit-for-review`. The single `image` field on the store/update
 * request is the only image a vendor can set, and it always replaces
 * `image`/`image_url` above; this array is whatever `showWith()` eager-loads
 * for display only.
 */
export interface ProductImageSummary {
  id: number;
  url: string;
  image_variants?: ImageSource[];
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

/**
 * Read-only, same reasoning as {@link ProductImageSummary}: no vendor-api
 * route creates, updates or destroys a variant. Shown on the detail page as
 * information only.
 */
export interface ProductVariantSummary {
  id: number;
  sku: string | null;
  name: string | null;
  price: number;
  compare_at_price: number | null;
  is_active: boolean;
  sort_order: number;
}

/**
 * `Modules/Product/App/resources/Vendor/Product/ProductResource` — a bare
 * subclass of the tenant `ProductResource` with no field differences; vendor
 * scoping (vendor_id + tenant_id) is enforced entirely in the controller.
 *
 * `indexWith()` eager-loads `translations`, `brand`, `categories` — all three
 * are present on both list rows and the detail record. `images` and
 * `variants` are eager-loaded on `show` only (`showWith()`), so a list row
 * never carries them; there is no vendor-api index route that would let a
 * "stock" or "price" column be derived from anything on the list response —
 * pricing and inventory both live on `variants`, which is a show-only,
 * read-only relation here.
 */
export interface Product {
  id: number;
  tenant_id: number;
  vendor_id: number | null;
  brand_id: number | null;
  type: ProductType;
  type_label?: string;
  status: ProductStatus;
  status_label?: string;
  sku: string | null;
  slug: string | null;
  image: string | null;
  image_url: string | null;
  image_variants?: ImageSource[];
  sort_order: number | null;
  /** Boolean, NOT 0|1 — re-cast by the resource. */
  is_featured: boolean;
  weight: number | null;
  weight_unit: WeightUnit | null;
  width: number | null;
  height: number | null;
  depth: number | null;
  dimension_unit: string | null;
  /** Never vendor-writable — absent from both `StoreProductRequest` and `UpdateProductRequest`. */
  tax_class_id: number | null;
  published_at: string | null;
  /** Present only when `variants` is loaded (show). */
  is_publishable?: boolean;
  created_at: string | null;
  updated_at: string | null;
  /** Active-locale translated name (Astrotomic accessor). */
  name?: string | null;
  description?: string | null;
  short_description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  translations?: ProductTranslations;
  brand?: ProductBrandSummary | null;
  /** Present on both index and show. */
  categories?: ProductCategorySummary[];
  /** Show only — see {@link ProductImageSummary}. */
  images?: ProductImageSummary[];
  /** Show only — see {@link ProductVariantSummary}. */
  variants?: ProductVariantSummary[];
}

/** Per-locale writable fields — all six `StoreProductRequest` validates. */
export interface ProductLocalePayload {
  name: string;
  slug?: string | null;
  description?: string | null;
  short_description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

/**
 * `StoreProductRequest` / `UpdateProductRequest` (vendor surface).
 *
 * Two things that never appear here, both confirmed against the Laravel
 * source rather than assumed:
 *
 * - **No `status`.** Both requests mark it `['prohibited']` — a vendor
 *   produces drafts only; `ProductsApiService.submitForReview()` is the sole
 *   path to `UNDER_REVIEW`.
 * - **No `tax_class_id`, no pricing/currency fields.** Neither request
 *   validates them. Product pricing lives on `variants`, which has no
 *   vendor-api write route at all in Phase 1 — out of scope per the plan,
 *   confirmed rather than assumed.
 *
 * `UpdateProductRequest` validates a **narrower** set than
 * `StoreProductRequest`: only `weight`/`weight_unit` of the physical fields —
 * `width`, `height`, `depth`, `dimension_unit`, `sort_order` and
 * `is_featured` are validated on create only. The form still submits all of
 * them on every save regardless of mode; a Laravel `FormRequest` only
 * validates (and — if the service reads `$request->validated()` —
 * mass-assigns) the keys it lists rules for, so the extra keys on an update
 * request are inert rather than rejected. This is a real backend asymmetry,
 * not a frontend gap — flagged for backend follow-up.
 */
export interface ProductCreatePayload {
  type: ProductType;
  sku?: string | null;
  slug?: string | null;
  /** Multipart only when present; `toRequestBody` decides the body shape. */
  image?: File | null;
  /** Gallery additions — each becomes a `product_images` row server-side. */
  images?: File[];
  brand_id?: number | null;
  /** Category ids; the first is treated as primary. Omitted leaves the pivot alone. */
  categories?: number[];
  weight?: number | string | null;
  weight_unit?: WeightUnit | null;
  width?: number | string | null;
  height?: number | string | null;
  depth?: number | string | null;
  dimension_unit?: string | null;
  sort_order?: number | null;
  is_featured?: 0 | 1;
  en: ProductLocalePayload;
  ar: ProductLocalePayload;
}

export type ProductUpdatePayload = ProductCreatePayload;
