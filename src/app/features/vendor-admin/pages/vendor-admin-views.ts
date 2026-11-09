import { I18nService } from '@core/i18n/i18n.service';
import { VendorAdminStaff } from '../models/vendor-admin-staff.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function activeStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('vendorStaff.status.active'),
    0: i18n.instant('vendorStaff.status.inactive'),
  };
}

export function activeStatusVariant(isActive: boolean | null | undefined): StatusChipVariant {
  return isActive ? 'success' : 'muted';
}

export function vendorAdminColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<VendorAdminStaff>[] {
  const dash = i18n.instant('vendorStaff.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      rowLink: true,
      reference: (row) => ({ type: 'vendorStaff' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('vendorStaff.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    {
      key: 'email',
      header: i18n.instant('vendorStaff.columns.email'),
      cell: (row) => row.email ?? dash,
    },
    {
      key: 'role',
      header: i18n.instant('vendorStaff.columns.role'),
      cell: (row) => row.role?.name ?? dash,
      // `role_id` is unconditional on the resource while `role` is only
      // `whenLoaded`, so the link survives a payload that omits the relation.
      // A foreign reference never drives whole-row navigation (see
      // `DataTableComponent.rowCommands`), so the row still opens the staff
      // member while this cell opens the role.
      reference: (row) => ({ type: 'vendorRole' as const, id: row.role_id }),
    },
    { key: 'is_active', header: i18n.instant('vendorStaff.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('vendorStaff.columns.createdAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function vendorAdminFilters(
  i18n: I18nService,
  sources: { role: EntitySelectSource },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'roleId',
      label: i18n.instant('vendorStaff.filters.role'),
      source: sources.role,
    },
    {
      key: 'isActive',
      label: i18n.instant('vendorStaff.filters.status'),
      options: [
        { label: i18n.instant('vendorStaff.status.active'), value: 1 },
        { label: i18n.instant('vendorStaff.status.inactive'), value: 0 },
      ],
    },
  ];
}

export function vendorAdminSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('vendorStaff.columns.name'), value: 'name' },
      { label: i18n.instant('vendorStaff.columns.email'), value: 'email' },
      { label: i18n.instant('vendorStaff.columns.createdAt'), value: 'created_at' },
    ],
  };
}
