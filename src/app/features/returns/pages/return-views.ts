import { I18nService } from '@core/i18n/i18n.service';
import { ReturnItemCondition, ReturnItemConditionValues } from '@domain/enums/return-item-condition';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  VendorReturnRecommendation,
  VendorReturnRecommendationValues,
} from '@domain/enums/vendor-return-recommendation';
import { OrderReturn } from '../models/return.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function returnColumns(i18n: I18nService, locale: string): readonly DataTableColumn<OrderReturn>[] {
  const dash = i18n.instant('returns.emptyValue');

  return [
    {
      key: 'return_number',
      header: i18n.instant('returns.columns.number'),
      cell: (row) => row.return_number,
    },
    {
      key: 'order_id',
      header: i18n.instant('returns.columns.order'),
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
    },
    { key: 'status', header: i18n.instant('returns.columns.status') },
    {
      key: 'approved_at',
      header: i18n.instant('returns.columns.approvedAt'),
      cell: (row) => formatBackendUtcDateTime(row.approved_at, locale, 'medium', dash),
    },
    {
      key: 'created_at',
      header: i18n.instant('returns.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function returnFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('returns.filters.status'),
      options: ReturnStatusValues.map((value) => ({
        label: i18n.instant(`returns.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Colour follows outcome, not sequence position: `restocked`/`refunded`/
 * `exchanged` are the good terminal outcomes; `rejected` reads negative;
 * everything still moving (`pending`, `approved`, `received`) reads pending.
 * A vendor's own advisory `inspect` call never changes this — it always
 * reflects the Tenant Admin's own transition.
 */
export function returnStatusVariant(status: ReturnStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [ReturnStatus.RESTOCKED, ReturnStatus.REFUNDED, ReturnStatus.EXCHANGED],
    pending: [ReturnStatus.PENDING, ReturnStatus.APPROVED, ReturnStatus.RECEIVED],
    negative: [ReturnStatus.REJECTED],
  });
}

export function returnStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ReturnStatusValues.map((value) => [value, i18n.instant(`returns.statuses.${value}`)]),
  );
}

export function returnConditionOptions(
  i18n: I18nService,
): readonly { value: ReturnItemCondition; label: string }[] {
  return ReturnItemConditionValues.map((value) => ({
    value,
    label: i18n.instant(`returns.conditions.${value}`),
  }));
}

export function returnRecommendationOptions(
  i18n: I18nService,
): readonly { value: VendorReturnRecommendation; label: string }[] {
  return VendorReturnRecommendationValues.map((value) => ({
    value,
    label: i18n.instant(`returns.recommendations.${value}`),
  }));
}

export function returnConditionLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ReturnItemConditionValues.map((value) => [value, i18n.instant(`returns.conditions.${value}`)]),
  );
}
