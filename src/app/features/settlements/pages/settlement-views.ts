import { I18nService } from '@core/i18n/i18n.service';
import { SettlementStatus, SettlementStatusValues } from '@domain/enums/settlement-status';
import { Settlement, SettlementLine } from '../models/settlement.model';
import { Payout } from '../models/payout.model';
import { EntityReference } from '@shared/utils/entity-destinations';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formatBackendUtcDateRange } from '@shared/utils/date-range';
import { statusTone } from '@shared/utils/status-tone';

export function settlementColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Settlement>[] {
  const dash = i18n.instant('settlements.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'settlement_number',
      header: i18n.instant('settlements.columns.settlementNumber'),
    },
    { key: 'status', header: i18n.instant('settlements.columns.status') },
    {
      key: 'period',
      header: i18n.instant('settlements.columns.period'),
      cell: (row) =>
        formatBackendUtcDateRange(row.period_start, row.period_end, locale, dash, dash),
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

/**
 * The statement's own line columns, rendered through `app-data-table`'s
 * `rows` input. `amount` is `align: 'end'` and stays the decimal STRING the
 * API sent.
 */
export function settlementLineColumns(
  i18n: I18nService,
): readonly DataTableColumn<SettlementLine>[] {
  return [
    { key: 'line_type_label', header: i18n.instant('settlements.lines.type') },
    { key: 'source', header: i18n.instant('settlements.lines.source') },
    { key: 'description', header: i18n.instant('settlements.lines.description') },
    { key: 'amount', header: i18n.instant('settlements.lines.amount'), align: 'end' },
    { key: 'effective_at', header: i18n.instant('settlements.lines.effectiveAt') },
  ];
}

/** The payouts embedded on a settlement's `show` payload. */
export function settlementPayoutColumns(i18n: I18nService): readonly DataTableColumn<Payout>[] {
  return [
    {
      key: 'payout_number',
      header: i18n.instant('settlements.payouts.columns.payoutNumber'),
      rowLink: true,
      reference: (row) => ({ type: 'payout' as const, id: row.id }),
    },
    { key: 'status', header: i18n.instant('settlements.payouts.columns.status') },
    { key: 'amount', header: i18n.instant('settlements.payouts.columns.amount'), align: 'end' },
    { key: 'provider', header: i18n.instant('settlements.payouts.columns.provider') },
  ];
}

/**
 * Where a settlement line came from, as a linkable destination.
 *
 * Sale and commission IDs both identify the original commission snapshot.
 * Carry-forward identifies the prior settlement. Refund identifies a refund
 * item, not a refund header; reversal/manual IDs identify adjustment rows.
 * Those kinds have no vendor detail destination, so stay plain text. Unknown
 * kinds never acquire a guessed route.
 */
export function settlementLineSourceReference(line: SettlementLine): EntityReference | null {
  if (!Number.isInteger(line.source_id) || (line.source_id ?? 0) < 1) return null;
  switch (line.source_type) {
    case 'sale':
    case 'commission':
      return { type: 'commission', id: line.source_id };
    case 'carry_forward':
      return { type: 'settlement', id: line.source_id };
    case 'payout_return':
      return line.payout_id ? { type: 'payout', id: line.payout_id } : null;
    default:
      return null;
  }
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
    positive: [SettlementStatus.PAID, SettlementStatus.APPROVED],
    pending: [SettlementStatus.GENERATING, SettlementStatus.PAYOUT_PENDING],
    negative: [SettlementStatus.FAILED, SettlementStatus.DISPUTED],
    neutral: [SettlementStatus.CLOSED],
  });
}

export function settlementStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    SettlementStatusValues.map((value) => [value, i18n.instant(`settlements.statuses.${value}`)]),
  );
}
