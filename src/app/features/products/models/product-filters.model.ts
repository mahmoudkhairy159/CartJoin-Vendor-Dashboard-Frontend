import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';
import { ProductStatus, ProductStatusValues } from '@domain/enums/product-status';
import { ProductType, ProductTypeValues } from '@domain/enums/product-type';

/**
 * `ProductController::indexFilters()` (vendor surface) whitelists `search`
 * (base) plus `status`, `type`, `brandId`, `categoryId` before merging
 * `tenantId`/`vendorId` server-side — neither of which is a client filter.
 *
 * There is no `isFeatured` filter here: unlike the tenant surface's
 * `ProductFilter`, the vendor `indexFilters()` array does not forward it, so
 * offering the control would silently do nothing.
 */
export interface ProductFilters {
  brandId: number;
  categoryId: number;
  status: ProductStatus;
  type: ProductType;
}

export const enumQueryValue =
  <T extends number>(values: readonly T[]) =>
  (raw: unknown): T | undefined => {
    const parsed = positiveIntegerQueryValue(raw);
    return (values as readonly unknown[]).includes(parsed) ? (parsed as T) : undefined;
  };

export const PRODUCT_FILTER_SPEC: FilterSpec<ProductFilters> = {
  brandId: positiveIntegerQueryValue,
  categoryId: positiveIntegerQueryValue,
  status: enumQueryValue<ProductStatus>(ProductStatusValues),
  type: enumQueryValue<ProductType>(ProductTypeValues),
};

export type ProductListQuery = ListQuery<ProductFilters>;

/** `ProductFilters` without the brand dimension. */
export type BrandProductFilters = Omit<ProductFilters, 'brandId'>;

/** `ProductFilters` without the category dimension. */
export type CategoryProductFilters = Omit<ProductFilters, 'categoryId'>;

/**
 * The parent dimension a scoped Products tab (brand / category detail pages)
 * is pinned to.
 */
export type ScopedProductScopeKey = 'brandId' | 'categoryId';

/**
 * Filter spec for the brand detail page's Products tab: the domain filters of
 * {@link PRODUCT_FILTER_SPEC} minus `brandId`. The tab is always scoped to the
 * page's brand through the list controller's `fixedFilters`, so neither the
 * URL nor the filter bar may carry (or widen) a brand selection.
 */
export const BRAND_PRODUCT_FILTER_SPEC: FilterSpec<BrandProductFilters> = {
  categoryId: positiveIntegerQueryValue,
  status: enumQueryValue<ProductStatus>(ProductStatusValues),
  type: enumQueryValue<ProductType>(ProductTypeValues),
};

/**
 * Filter spec for the category detail page's Products tab: the domain filters
 * of {@link PRODUCT_FILTER_SPEC} minus `categoryId` — same pinned-scope rule
 * as {@link BRAND_PRODUCT_FILTER_SPEC}.
 */
export const CATEGORY_PRODUCT_FILTER_SPEC: FilterSpec<CategoryProductFilters> = {
  brandId: positiveIntegerQueryValue,
  status: enumQueryValue<ProductStatus>(ProductStatusValues),
  type: enumQueryValue<ProductType>(ProductTypeValues),
};

/**
 * The filter spec for a scoped Products tab: the full domain spec minus the
 * dimension pinned by the parent page, typed back as the full filters type so
 * one `ListPageController` can serve both scopes. URL parsing iterates only
 * the spec's own keys, so the pinned dimension never reaches the URL or the
 * filter bar.
 */
export function scopedProductFilterSpec(
  scopeKey: ScopedProductScopeKey,
): FilterSpec<ProductFilters> {
  return (scopeKey === 'brandId'
    ? BRAND_PRODUCT_FILTER_SPEC
    : CATEGORY_PRODUCT_FILTER_SPEC) as unknown as FilterSpec<ProductFilters>;
}

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `products` (`sku`, `type`, `status`).
 * `name` lives on `product_translations` and is not sortable.
 */
export const PRODUCT_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'sku',
  'type',
  'status',
] as const;

/**
 * The columns the vendor product index actually sorts by — the vendor
 * `ProductController` does not override `BaseController::indexSortableColumns()`,
 * whose whitelist is exactly these three; `sku`/`type`/`status` requests
 * silently fall back to `created_at` server-side. The scoped Products tabs
 * (brand / category detail pages) offer only this honest subset.
 */
export const SCOPED_PRODUCTS_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
] as const;
