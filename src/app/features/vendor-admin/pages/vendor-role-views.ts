import { I18nService } from '@core/i18n/i18n.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRoleDetail } from '../models/vendor-role-form.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

export function permissionTypeLabels(i18n: I18nService): Readonly<Record<string, string>> {
  return {
    [VendorRolePermissionType.ALL]: i18n.instant('vendorRoles.permissionType.all'),
    [VendorRolePermissionType.CUSTOM]: i18n.instant('vendorRoles.permissionType.custom'),
  };
}

export function permissionTypeVariant(
  value: VendorRolePermissionType | null | undefined,
): StatusChipVariant {
  return value === VendorRolePermissionType.ALL ? 'success' : 'neutral';
}

export function vendorRoleColumns(i18n: I18nService): readonly DataTableColumn<VendorRoleDetail>[] {
  const dash = i18n.instant('vendorRoles.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      rowLink: true,
      reference: (row) => ({ type: 'vendorRole' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('vendorRoles.columns.name'),
      cell: (row) => row.name ?? dash,
    },
    { key: 'permission_type', header: i18n.instant('vendorRoles.columns.permissionType') },
    {
      key: 'admins_count',
      header: i18n.instant('vendorRoles.columns.staffCount'),
      cell: (row) => (row.admins_count ?? 0).toString(),
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}
