import { I18nService } from '@core/i18n/i18n.service';
import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import { Refund, RefundItem } from '../models/refund.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function refundColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Refund>[] {
  const dash = i18n.instant('refunds.emptyValue');

  return [

    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },    {
      key: 'order_id',
      header: i18n.instant('refunds.columns.order'),
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
    },
    { key: 'status', header: i18n.instant('refunds.columns.status') },
    {
      // `RefundController::index` (vendor) does not eager-load `items`, so
      // `vendor_amount` is never present on a list row — only on `show`. This
      // column stays honest about that rather than fabricating a total: it
      // renders the dash placeholder here and the real figure lives on the
      // detail page.
      key: 'vendor_amount',
      header: i18n.instant('refunds.columns.vendorAmount'),
      align: 'end',
      cell: (row) => row.vendor_amount ?? dash,
    },
    {
      key: 'settled_at',
      header: i18n.instant('refunds.columns.settledAt'),
      cell: (row) => formatBackendUtcDateTime(row.settled_at, locale, 'medium', dash),
    },
    {
      key: 'created_at',
      header: i18n.instant('refunds.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * A refund's own line columns, rendered through `app-data-table`'s `rows`
 * input. A refund line has no `id` and no detail route of its own — it is
 * identified by `order_item_id`, which has no vendor-side page either, so no
 * column declares a `reference` and no row is clickable.
 *
 * Money columns are `align: 'end'` and stay decimal STRINGS.
 */
export function refundItemColumns(i18n: I18nService): readonly DataTableColumn<RefundItem>[] {
  return [
    // The product the line refunded, from the checkout snapshot on
    // `order_items`. Rendered by a cell template so the name can carry a
    // product link and its SKU sub-line; the raw `order_item_id` is kept as
    // the fallback when the snapshot is absent.
    { key: 'product', header: i18n.instant('refunds.items.product') },
    { key: 'quantity', header: i18n.instant('refunds.items.quantity'), align: 'end' },
    { key: 'amount', header: i18n.instant('refunds.items.amount'), align: 'end' },
    { key: 'tax_amount', header: i18n.instant('refunds.items.taxAmount'), align: 'end' },
  ];
}

export function refundFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('refunds.filters.status'),
      options: RefundStatusValues.map((value) => ({
        label: i18n.instant(`refunds.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function refundStatusVariant(status: RefundStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [RefundStatus.SUCCEEDED],
    pending: [RefundStatus.PENDING, RefundStatus.MANUAL_PENDING],
    negative: [RefundStatus.FAILED],
  });
}

export function refundStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    RefundStatusValues.map((value) => [value, i18n.instant(`refunds.statuses.${value}`)]),
  );
}
