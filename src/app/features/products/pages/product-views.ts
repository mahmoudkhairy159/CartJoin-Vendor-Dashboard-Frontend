import { I18nService } from '@core/i18n/i18n.service';
import { ProductStatus, ProductStatusValues } from '@domain/enums/product-status';
import { ProductType, ProductTypeValues } from '@domain/enums/product-type';
import { ScopedProductScopeKey } from '../models/product-filters.model';
import {
  Product,
  ProductCategorySummary,
  ProductVariantSummary,
} from '@domain/models/product.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/** Maps the numeric enum to the i18n leaf under `products.status.*`. */
const PRODUCT_STATUS_I18N_KEY: Record<ProductStatus, string> = {
  [ProductStatus.DRAFT]: 'draft',
  [ProductStatus.ACTIVE]: 'active',
  [ProductStatus.INACTIVE]: 'inactive',
  [ProductStatus.ARCHIVED]: 'archived',
  [ProductStatus.UNDER_REVIEW]: 'underReview',
};

const PRODUCT_TYPE_I18N_KEY: Record<ProductType, string> = {
  [ProductType.SIMPLE]: 'simple',
  [ProductType.VARIABLE]: 'variable',
};

export function productStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return Object.fromEntries(
    ProductStatusValues.map((value) => [
      value,
      i18n.instant(`products.status.${PRODUCT_STATUS_I18N_KEY[value]}`),
    ]),
  );
}

export function productTypeLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return Object.fromEntries(
    ProductTypeValues.map((value) => [value, i18n.instant(`products.type.${PRODUCT_TYPE_I18N_KEY[value]}`)]),
  );
}

/**
 * Chips are driven by these generated-style maps, never the server's
 * `_label` fields (those arrive in the request's locale only, and a stale
 * enum value predates the current catalogue).
 */
export function productStatusVariant(status: ProductStatus | null | undefined): StatusChipVariant {
  return statusTone(status, {
    positive: [ProductStatus.ACTIVE],
    pending: [ProductStatus.UNDER_REVIEW],
    inactive: [ProductStatus.INACTIVE, ProductStatus.ARCHIVED],
    neutral: [ProductStatus.DRAFT],
  });
}

/**
 * Only a `DRAFT` may be sent for review. `UNDER_REVIEW` already has one
 * pending; `ACTIVE`/`INACTIVE`/`ARCHIVED` have already been through review at
 * least once and the backend exposes no resubmission route for them — hiding
 * the action here avoids offering a click that can only 404/422.
 */
export function canSubmitForReview(status: ProductStatus | null | undefined): boolean {
  return status === ProductStatus.DRAFT;
}

function primaryCategoryName(categories: ProductCategorySummary[] | undefined): string | null {
  const [first, ...rest] = categories ?? [];
  if (!first) {
    return null;
  }
  return ([first, ...rest].find((category) => category.pivot.is_primary) ?? first).name;
}

/**
 * List columns.
 *
 * No `price` column: the vendor `ProductResource` carries no price field at
 * all — pricing lives on `variants`. No stock/inventory column either:
 * `variants` (the only place any quantity-adjacent figure could come from) is
 * eager-loaded on `show` only (`showWith()`), never on `index`
 * (`indexWith()` loads `translations`, `brand`, `categories`) — so there is
 * nothing on a list row to derive either from. Both are confirmed absences,
 * not omissions.
 */
export function productColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Product>[] {
  const dash = i18n.instant('products.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      rowLink: true,
      reference: (row) => ({ type: 'product' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('products.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    {
      key: 'category',
      header: i18n.instant('products.columns.category'),
      cell: (row) => primaryCategoryName(row.categories) ?? dash,
    },
    {
      key: 'brand',
      header: i18n.instant('products.columns.brand'),
      cell: (row) => row.brand?.name ?? dash,
    },
    { key: 'status', header: i18n.instant('products.columns.status') },
    {
      key: 'updated_at',
      header: i18n.instant('products.columns.updatedAt'),
      cell: (row) => formatBackendUtcDateTime(row.updated_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function productFilters(
  i18n: I18nService,
  sources: { brand: EntitySelectSource; category: EntitySelectSource },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'brandId',
      label: i18n.instant('products.filters.brand'),
      source: sources.brand,
    },
    {
      kind: 'entity',
      key: 'categoryId',
      label: i18n.instant('products.filters.category'),
      source: sources.category,
    },
    {
      key: 'status',
      label: i18n.instant('products.filters.status'),
      options: ProductStatusValues.map((value) => ({
        label: i18n.instant(`products.status.${PRODUCT_STATUS_I18N_KEY[value]}`),
        value,
      })),
    },
    {
      key: 'type',
      label: i18n.instant('products.filters.type'),
      options: ProductTypeValues.map((value) => ({
        label: i18n.instant(`products.type.${PRODUCT_TYPE_I18N_KEY[value]}`),
        value,
      })),
    },
  ];
}

export function productSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('products.columns.updatedAt'), value: 'updated_at' },
      { label: i18n.instant('products.columns.sku'), value: 'sku' },
      { label: i18n.instant('products.columns.type'), value: 'type' },
      { label: i18n.instant('products.columns.status'), value: 'status' },
    ],
  };
}

/**
 * Columns for the scoped Products tab (brand / category detail pages): the
 * products-list information set re-centered on what a parent page needs —
 * SKU and created replace the category column, type joins status as a badge,
 * and brand stays plain text because every row of a brand tab shares it.
 * Same confirmed absences as {@link productColumns}: no price or stock column
 * (the vendor `ProductResource` carries neither on list rows).
 */
export function scopedProductColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Product>[] {
  const dash = i18n.instant('products.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      rowLink: true,
      reference: (row) => ({ type: 'product' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('products.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'sku', header: i18n.instant('products.columns.sku'), cell: (row) => row.sku ?? dash },
    {
      key: 'brand',
      header: i18n.instant('products.columns.brand'),
      cell: (row) => row.brand?.name ?? dash,
    },
    { key: 'type', header: i18n.instant('products.columns.type') },
    { key: 'status', header: i18n.instant('products.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('products.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * Filter-bar definitions for a scoped Products tab: {@link productFilters}
 * minus the entity select of the pinned dimension — the list is already
 * scoped to the parent page's brand / category.
 */
export function scopedProductFilters(
  i18n: I18nService,
  sources: { brand: EntitySelectSource; category: EntitySelectSource },
  scopeKey: ScopedProductScopeKey,
): readonly FilterDefinition[] {
  return productFilters(i18n, sources).filter((definition) => definition.key !== scopeKey);
}

/**
 * Sort menu for a scoped Products tab, restricted to
 * `SCOPED_PRODUCTS_SORTABLE_COLUMNS` — the honest subset the vendor product
 * index sorts by (sku/type/status requests silently fall back to
 * `created_at` server-side).
 */
export function scopedProductSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    ...productSortDefinition(i18n),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('products.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('products.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}

export function weightUnitOptions(i18n: I18nService): readonly { label: string; value: number }[] {
  return [
    { label: i18n.instant('products.weightUnit.g'), value: 1 },
    { label: i18n.instant('products.weightUnit.kg'), value: 2 },
    { label: i18n.instant('products.weightUnit.lb'), value: 3 },
  ];
}

/**
 * A product's variants, for the detail page's read-only summary.
 *
 * Rendered through `app-data-table`'s `rows` input so the set gets real
 * column headers, right-aligned money and the `.tagus-table-cards` mobile
 * stack — it used to be a `<ul>` of flex rows with no header at all, so a
 * bare number in the second column was unlabelled.
 *
 * Variants have no vendor-api write or detail route, so no column declares a
 * `reference` and no row is clickable.
 */
export function productVariantColumns(
  i18n: I18nService,
): readonly DataTableColumn<ProductVariantSummary>[] {
  return [
    { key: 'name', header: i18n.instant('products.detail.variantColumns.name') },
    { key: 'sku', header: i18n.instant('products.detail.variantColumns.sku') },
    { key: 'price', header: i18n.instant('products.detail.variantColumns.price'), align: 'end' },
    {
      key: 'compare_at_price',
      header: i18n.instant('products.detail.variantColumns.compareAtPrice'),
      align: 'end',
    },
    { key: 'is_active', header: i18n.instant('products.detail.variantColumns.status') },
  ];
}
