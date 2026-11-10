import { I18nService } from '@core/i18n/i18n.service';
import { InventoryBalance } from '@domain/models/inventory.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * List columns.
 *
 * `product` is rendered by a cell template in the list HTML, not by a `cell`
 * function, because it is an `app-entity-link` to `/products/:id` rather than
 * text — `product` is a registered destination in
 * `shared/utils/entity-destinations.ts`.
 *
 * `variant` now shows the variant's own translated name and falls back to
 * `#id` only when the variant row is missing. `location_id` is still a bare
 * id: this guard exposes no location lookup endpoint (see
 * `models/inventory-filters.model.ts`) and `location` is not a registered
 * entity destination.
 *
 * `available` is always the server-derived `on_hand - reserved`; it is never
 * recomputed client-side.
 */
export function inventoryBalanceColumns(i18n: I18nService): readonly DataTableColumn<InventoryBalance>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'product', header: i18n.instant('inventory.list.columns.product') },
    {
      key: 'sku',
      header: i18n.instant('inventory.list.columns.sku'),
      cell: (row) => row.sku ?? dash,
    },
    {
      key: 'variant_id',
      header: i18n.instant('inventory.list.columns.variant'),
      // Named variants are rare in the seeded data; the product name is the
      // readable fallback (variant 21 OF "Portable Bluetooth Speaker").
      cell: (row) => row.variant_name ?? row.product_name ?? `#${row.variant_id}`,
    },
    {
      key: 'location_id',
      header: i18n.instant('inventory.list.columns.location'),
      // The vendor resource emits `location_name`/`location_code`
      // (denormalised — this guard has no location index to resolve ids
      // against). Bare id only when the location row is missing.
      cell: (row) => row.location_name ?? (row.location_code ? `${row.location_code}` : `#${row.location_id}`),
    },
    { key: 'on_hand', header: i18n.instant('inventory.list.columns.onHand'), align: 'end' },
    { key: 'reserved', header: i18n.instant('inventory.list.columns.reserved'), align: 'end' },
    { key: 'available', header: i18n.instant('inventory.list.columns.available'), align: 'end' },
    { key: 'lowStock', header: i18n.instant('inventory.list.columns.lowStock') },
  ];
}

/** `1`/`0` so `app-status-chip`'s boolean-ish derivation (`1` → danger tone here, via an explicit variant) applies. */
export function inventoryLowStockValue(row: InventoryBalance): 0 | 1 {
  return row.is_low_stock ? 1 : 0;
}

export function inventoryLowStockVariant(value: 0 | 1): StatusChipVariant {
  return value === 1 ? 'danger' : 'success';
}

export function inventoryLowStockLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return {
    1: i18n.instant('inventory.list.lowStockLabel'),
    0: i18n.instant('inventory.list.inStockLabel'),
  };
}

/**
 * No entity pickers: `variantId`/`locationId`/`productId` have no
 * vendor-scoped lookup wired into the shared filter bar here (see
 * `models/inventory-filters.model.ts`), so all three are plain numeric text
 * filters. `lowStock` is the one true yes/no toggle the backend implements.
 *
 * `dateRange` is in the spec but has no control: `FilterDefinition` has no
 * date-pair kind yet.
 */
export function inventoryBalanceFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      kind: 'text',
      key: 'productId',
      label: i18n.instant('inventory.list.filters.productId'),
      placeholder: i18n.instant('inventory.list.filters.idPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'variantId',
      label: i18n.instant('inventory.list.filters.variantId'),
      placeholder: i18n.instant('inventory.list.filters.idPlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'locationId',
      label: i18n.instant('inventory.list.filters.locationId'),
      placeholder: i18n.instant('inventory.list.filters.idPlaceholder'),
      dir: 'ltr',
    },
    {
      key: 'lowStock',
      label: i18n.instant('inventory.list.filters.lowStock'),
      options: [
        { label: i18n.instant('inventory.list.lowStockLabel'), value: 1 },
        { label: i18n.instant('inventory.list.inStockLabel'), value: 0 },
      ],
    },
  ];
}
