import { I18nService } from '@core/i18n/i18n.service';
import { PayoutStatus, PayoutStatusValues } from '@domain/enums/payout-status';
import { Payout } from '../models/payout.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function payoutColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Payout>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'payout_number', header: i18n.instant('settlements.payouts.columns.payoutNumber') },
    {
      key: 'settlement_id',
      header: i18n.instant('settlements.payouts.columns.settlement'),
      reference: (row) => ({ type: 'settlement' as const, id: row.settlement_id }),
    },
    { key: 'status', header: i18n.instant('settlements.payouts.columns.status') },
    { key: 'amount', header: i18n.instant('settlements.payouts.columns.amount'), align: 'end' },
    { key: 'provider', header: i18n.instant('settlements.payouts.columns.provider') },
    {
      key: 'paid_at',
      header: i18n.instant('settlements.payouts.columns.paidAt'),
      cell: (row) => formatBackendUtcDateTime(row.paid_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function payoutFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('settlements.payouts.filters.status'),
      options: PayoutStatusValues.map((value) => ({
        label: i18n.instant(`settlements.payouts.statuses.${value}`),
        value,
      })),
    },
  ];
}

export function payoutStatusVariant(status: PayoutStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [PayoutStatus.PAID],
    pending: [
      PayoutStatus.PENDING,
      PayoutStatus.PROCESSING,
      PayoutStatus.HELD,
      PayoutStatus.OUTCOME_UNKNOWN,
    ],
    negative: [PayoutStatus.FAILED, PayoutStatus.CANCELLED],
  });
}

export function payoutStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    PayoutStatusValues.map((value) => [
      value,
      i18n.instant(`settlements.payouts.statuses.${value}`),
    ]),
  );
}
