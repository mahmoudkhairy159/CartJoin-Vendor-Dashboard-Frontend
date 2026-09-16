import { I18nService } from '@core/i18n/i18n.service';
import { RefundStatus, RefundStatusValues } from '@domain/enums/refund-status';
import { Refund } from '../models/refund.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function refundColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Refund>[] {
  const dash = i18n.instant('refunds.emptyValue');

  return [
    {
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
