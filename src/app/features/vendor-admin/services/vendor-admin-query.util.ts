import { QueryParamValue } from '@core/api/query-params.util';
import { sortQueryParams } from '@shared/utils/list-query';
import {
  VENDOR_ADMIN_SORTABLE_COLUMNS,
  VendorAdminInviteListQuery,
  VendorAdminListQuery,
} from '../models/vendor-admin-filters.model';

/**
 * `VendorAdminController::index` — the one module whose `handleIndex` default
 * is `per_page=10`, not the platform-wide 15. Sending it explicitly means no
 * special-casing is needed anywhere else: the backend only falls back to its
 * own default when the param is entirely absent.
 */
export const VENDOR_STAFF_PAGE_SIZE = 10;

export function vendorAdminListParams(
  query: VendorAdminListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? VENDOR_STAFF_PAGE_SIZE,
    search: query.search,
    roleId: query.roleId,
    isActive: query.isActive,
    ...sortQueryParams(query.sort, VENDOR_ADMIN_SORTABLE_COLUMNS),
  };
}

export function vendorAdminInviteListParams(
  query: VendorAdminInviteListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page ?? 15,
    search: query.search,
    status: query.status,
  };
}
