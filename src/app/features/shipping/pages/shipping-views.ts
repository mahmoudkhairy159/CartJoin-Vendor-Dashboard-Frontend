import { I18nService } from '@core/i18n/i18n.service';
import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';
import { Shipment } from '../models/shipment.model';

export function shipmentColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Shipment>[] {
  const dash = i18n.instant('shipping.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      rowLink: true,
      reference: (row) => ({ type: 'shipment' as const, id: row.id }),
    },
    {
      key: 'order',
      header: i18n.instant('shipping.columns.order'),
      cell: (row) => row.order?.order_number ?? String(row.order_id),
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
    },
    {
      key: 'carrier',
      header: i18n.instant('shipping.columns.carrier'),
      cell: (row) => row.carrier ?? dash,
    },
    {
      key: 'tracking_number',
      header: i18n.instant('shipping.columns.trackingNumber'),
      cell: (row) => row.tracking_number ?? dash,
    },
    { key: 'status', header: i18n.instant('shipping.columns.status') },
    {
      key: 'shipped_at',
      header: i18n.instant('shipping.columns.shippedAt'),
      cell: (row) => formatBackendUtcDateTime(row.shipped_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function shipmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('shipping.filters.status'),
      options: ShipmentStatusValues.map((value) => ({
        label: i18n.instant(`shipping.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Colour follows how far along fulfillment is: `DELIVERED` is the good
 * terminal outcome; `RETURNED` reads as negative (something went wrong);
 * everything in between is in-progress.
 */
export function shipmentStatusVariant(status: ShipmentStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [ShipmentStatus.DELIVERED],
    negative: [ShipmentStatus.RETURNED],
    pending: [
      ShipmentStatus.PENDING,
      ShipmentStatus.PICKED,
      ShipmentStatus.PACKED,
      ShipmentStatus.DISPATCHED,
      ShipmentStatus.IN_TRANSIT,
    ],
  });
}

export function shipmentStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ShipmentStatusValues.map((value) => [value, i18n.instant(`shipping.statuses.${value}`)]),
  );
}
