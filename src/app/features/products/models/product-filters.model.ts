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
