import { I18nService } from '@core/i18n/i18n.service';
import {
  ReturnItemCondition,
  ReturnItemConditionValues,
} from '@domain/enums/return-item-condition';
import { ReturnStatus, ReturnStatusValues } from '@domain/enums/return-status';
import {
  VendorReturnRecommendation,
  VendorReturnRecommendationValues,
} from '@domain/enums/vendor-return-recommendation';
import { OrderReturn, ReturnItem } from '../models/return.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function returnColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<OrderReturn>[] {
  const dash = i18n.instant('returns.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'return_number',
      header: i18n.instant('returns.columns.number'),
      cell: (row) => row.return_number,
    },
    {
      key: 'order_id',
      header: i18n.instant('returns.columns.order'),
      reference: (row) => ({ type: 'order' as const, id: row.order_id }),
      // The eager-loaded order number, falling back to the bare id when the
      // embed is absent (the resource gates it with whenLoaded).
      cell: (row) => row.order?.order_number ?? `#${row.order_id}`,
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

/**
 * The read-only view of a return's lines, for a vendor without
 * `returns.inspect`. Rendered through `app-data-table`'s `rows` input.
 *
 * A return line's own id still has no detail route, so no column declares a
 * `reference`. The `line` cell template links to the PRODUCT instead — the
 * vendor resource now carries the `order_items` snapshot (`product_id`,
 * `product_name`, `variant_name`, `sku`), and `product` is a registered
 * entity destination on this guard.
 */
export function returnItemColumns(i18n: I18nService): readonly DataTableColumn<ReturnItem>[] {
  return [
    { key: 'line', header: i18n.instant('returns.items.line') },
    { key: 'quantity_requested', header: i18n.instant('returns.items.requested'), align: 'end' },
    { key: 'quantity_received', header: i18n.instant('returns.items.received'), align: 'end' },
    { key: 'condition_label', header: i18n.instant('returns.items.condition') },
    {
      key: 'vendor_recommendation_label',
      header: i18n.instant('returns.items.recommendation'),
    },
  ];
}

/**
 * The editable inspection grid, for a vendor WITH `returns.inspect`.
 *
 * Every editable column renders its control through a cell template that
 * binds the row's own `FormGroup` explicitly — a `formGroupName` would
 * resolve lexically to the outer `<form>`'s container rather than to the
 * per-row group, because `ng-template` content is declared on the host but
 * rendered inside `app-data-table`.
 *
 * Six columns overflowed on mobile as a raw table; `app-data-table` collapses
 * them into the `.tagus-table-cards` stack below its breakpoint and scrolls
 * inside the card above it.
 */
export function returnInspectColumns(i18n: I18nService): readonly DataTableColumn<ReturnItem>[] {
  return [
    { key: 'line', header: i18n.instant('returns.items.line') },
    { key: 'quantity_requested', header: i18n.instant('returns.items.requested'), align: 'end' },
    { key: 'condition', header: i18n.instant('returns.inspect.fields.condition') },
    { key: 'restock', header: i18n.instant('returns.inspect.fields.restock') },
    {
      key: 'vendor_recommendation',
      header: i18n.instant('returns.inspect.fields.recommendation'),
    },
    { key: 'inspection_notes', header: i18n.instant('returns.inspect.fields.notes') },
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
    positive: [ReturnStatus.APPROVED, ReturnStatus.RESTOCKED, ReturnStatus.EXCHANGED],
    pending: [ReturnStatus.PENDING],
    inactive: [ReturnStatus.REFUNDED],
    neutral: [ReturnStatus.RECEIVED],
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
