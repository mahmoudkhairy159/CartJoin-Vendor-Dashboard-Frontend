import { I18nService } from '@core/i18n/i18n.service';
import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import { Settlement } from '../models/settlement.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function settlementColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Settlement>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    {
      key: 'settlement_number',
      header: i18n.instant('settlements.columns.settlementNumber'),
    },
    { key: 'status', header: i18n.instant('settlements.columns.status') },
    {
      key: 'period',
      header: i18n.instant('settlements.columns.period'),
      cell: (row) =>
        `${formatBackendUtcDateTime(row.period_start, locale, 'short', dash)} – ${formatBackendUtcDateTime(row.period_end, locale, 'short', dash)}`,
    },
    { key: 'net_amount', header: i18n.instant('settlements.columns.netAmount'), align: 'end' },
    {
      key: 'closed_at',
      header: i18n.instant('settlements.columns.closedAt'),
      cell: (row) => formatBackendUtcDateTime(row.closed_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function settlementFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('settlements.filters.status'),
      options: SettlementStatusValues.map((value) => ({
        label: i18n.instant(`settlements.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function settlementStatusVariant(status: SettlementStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [SettlementStatus.PAID],
    pending: [
      SettlementStatus.GENERATING,
      SettlementStatus.CLOSED,
      SettlementStatus.APPROVED,
      SettlementStatus.PAYOUT_PENDING,
    ],
    negative: [SettlementStatus.FAILED, SettlementStatus.DISPUTED],
  });
}

export function settlementStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    SettlementStatusValues.map((value) => [value, i18n.instant(`settlements.statuses.${value}`)]),
  );
}
