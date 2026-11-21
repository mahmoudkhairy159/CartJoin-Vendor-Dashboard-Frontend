import { I18nService } from '@core/i18n/i18n.service';
import { InventoryAdjustmentStatus } from '@domain/enums/inventory-adjustment-status';
import { InventoryAdjustment, InventoryBalance } from '@domain/models/inventory.model';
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
export function inventoryBalanceColumns(
  i18n: I18nService,
): readonly DataTableColumn<InventoryBalance>[] {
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

// ---------------------------------------------------------------------------
// Adjustments
// ---------------------------------------------------------------------------

/**
 * Columns for the adjustments history.
 *
 * `items` is summarised as a line count rather than expanded: the vendor
 * surface returns only the lines this vendor owns, so a tenant-authored
 * adjustment spanning several vendors shows a count that is correct for the
 * reader but is not the record's own total — a number worth showing, not
 * worth presenting as authoritative. The lines themselves are rendered by a
 * cell template.
 *
 * `location_id` stays a bare id for the same reason it does on balances:
 * there is no vendor-scoped location lookup endpoint.
 */
export function inventoryAdjustmentColumns(
  i18n: I18nService,
): readonly DataTableColumn<InventoryAdjustment>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'created_at', header: i18n.instant('inventory.adjustments.columns.createdAt') },
    { key: 'status', header: i18n.instant('inventory.adjustments.columns.status') },
    {
      key: 'reason',
      header: i18n.instant('inventory.adjustments.columns.reason'),
      cell: (row) => row.reason || dash,
    },
    { key: 'items', header: i18n.instant('inventory.adjustments.columns.items') },
    {
      key: 'location_id',
      header: i18n.instant('inventory.list.columns.location'),
      cell: (row) => `#${row.location_id}`,
    },
    {
      key: 'notes',
      header: i18n.instant('inventory.adjustments.columns.notes'),
      cell: (row) => row.notes || dash,
    },
  ];
}

export function inventoryAdjustmentStatusLabels(
  i18n: I18nService,
): Readonly<Record<number, string>> {
  return {
    [InventoryAdjustmentStatus.PENDING]: i18n.instant('inventory.adjustments.statuses.pending'),
    [InventoryAdjustmentStatus.APPLIED]: i18n.instant('inventory.adjustments.statuses.applied'),
  };
}

/**
 * `APPLIED` is the resting state and reads as success; `PENDING` means stock
 * has not moved yet, which is a caution rather than a failure.
 */
export function inventoryAdjustmentStatusVariant(value: number): StatusChipVariant {
  return value === InventoryAdjustmentStatus.APPLIED ? 'success' : 'warning';
}

/**
 * `InventoryAdjustmentController::index` (vendor) whitelists `search`,
 * `status`, `locationId` and `dateRange`. `dateRange` has no control for the
 * same reason it has none on balances — `FilterDefinition` has no date-pair
 * kind — but it round-trips through the URL and is forwarded by the service.
 */
export function inventoryAdjustmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('inventory.adjustments.columns.status'),
      options: [
        {
          label: i18n.instant('inventory.adjustments.statuses.pending'),
          value: InventoryAdjustmentStatus.PENDING,
        },
        {
          label: i18n.instant('inventory.adjustments.statuses.applied'),
          value: InventoryAdjustmentStatus.APPLIED,
        },
      ],
    },
    {
      kind: 'text',
      key: 'locationId',
      label: i18n.instant('inventory.list.filters.locationId'),
      placeholder: i18n.instant('inventory.list.filters.idPlaceholder'),
      dir: 'ltr',
    },
  ];
}
