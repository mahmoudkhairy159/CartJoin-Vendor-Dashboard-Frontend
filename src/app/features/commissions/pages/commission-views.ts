import { I18nService } from '@core/i18n/i18n.service';
import {
  CommissionAdjustmentType,
  CommissionAdjustmentTypeValues,
} from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSourceValues } from '@domain/enums/commission-resolution-source';
import { CommissionStatus, CommissionStatusValues } from '@domain/enums/commission-status';
import { CommissionAdjustment, OrderItemCommission } from '../models/commission.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Columns, filters and status-chip tones for the commission screens.
 *
 * Every row carries a server-localized `status_label`/`type_label` beside its
 * enum value, but this dashboard still renders the **generated** label map
 * (matching Refunds' own convention) so a backend catalogue change cannot
 * make one table read differently from the next.
 */

// ---------------------------------------------------------------------------
// Label maps
// ---------------------------------------------------------------------------

function labelMap(
  i18n: I18nService,
  values: readonly (string | number)[],
  prefix: string,
): Record<string | number, string> {
  return Object.fromEntries(values.map((value) => [value, i18n.instant(`${prefix}.${value}`)]));
}

export const commissionStatusLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionStatusValues, 'commissions.statuses');

export const adjustmentTypeLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionAdjustmentTypeValues, 'commissions.adjustmentTypes');

export const resolutionSourceLabels = (i18n: I18nService) =>
  labelMap(i18n, CommissionResolutionSourceValues, 'commissions.resolutionSources');

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export function commissionStatusVariant(status: CommissionStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [CommissionStatus.SETTLED],
    neutral: [CommissionStatus.AVAILABLE],
    pending: [CommissionStatus.PENDING],
    inactive: [CommissionStatus.REVERSED],
  });
}

/** Goodwill gives money away; a correction/refund/return claws it back. Neither is an error. */
export function adjustmentTypeVariant(type: CommissionAdjustmentType | null): StatusChipVariant {
  return statusTone(type, {
    pending: [CommissionAdjustmentType.GOODWILL],
    neutral: [CommissionAdjustmentType.CORRECTION, CommissionAdjustmentType.MANUAL],
    inactive: [CommissionAdjustmentType.REFUND, CommissionAdjustmentType.RETURN],
  });
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

export function commissionColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<OrderItemCommission>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      key: 'order_id',
      header: i18n.instant('commissions.columns.order'),
      cell: (row) => `#${row.order_id}`,
    },
    {
      key: 'gross_amount',
      header: i18n.instant('commissions.columns.gross'),
      align: 'end',
    },
    {
      key: 'commission_amount',
      header: i18n.instant('commissions.columns.commission'),
      align: 'end',
    },
    {
      key: 'commission_percentage',
      header: i18n.instant('commissions.columns.percentage'),
      cell: (row) => (row.commission_percentage !== null ? `${row.commission_percentage}%` : dash),
      align: 'end',
    },
    { key: 'status', header: i18n.instant('commissions.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('commissions.columns.capturedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function adjustmentColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<CommissionAdjustment>[] {
  const dash = i18n.instant('commissions.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'type', header: i18n.instant('commissions.adjustments.columns.type') },
    {
      key: 'amount',
      header: i18n.instant('commissions.adjustments.columns.amount'),
      align: 'end',
    },
    {
      key: 'reason',
      header: i18n.instant('commissions.adjustments.columns.reason'),
      cell: (row) => row.reason ?? dash,
    },
    {
      key: 'order_item_id',
      header: i18n.instant('commissions.adjustments.columns.orderItem'),
      cell: (row) => `#${row.order_item_id}`,
    },
    {
      key: 'created_at',
      header: i18n.instant('commissions.adjustments.columns.recordedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
  ];
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export function commissionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('commissions.filters.status'),
      options: CommissionStatusValues.map((value) => ({
        label: i18n.instant(`commissions.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function adjustmentFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('commissions.adjustments.filters.type'),
      options: CommissionAdjustmentTypeValues.map((value) => ({
        label: i18n.instant(`commissions.adjustmentTypes.${value}`),
        value,
      })),
    },
  ];
}
