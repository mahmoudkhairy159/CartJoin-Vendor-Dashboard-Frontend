import { FilterSpec, ListQuery, positiveIntegerQueryValue, zeroOrOneQueryValue } from '@shared/utils/list-query';

/**
 * `VendorAdminController::indexFilters()` — `search` (base) plus `roleId` and
 * `isActive` before `vendor_id` is merged server-side.
 */
export interface VendorAdminFilters {
  roleId: number;
  isActive: 0 | 1;
}

export const VENDOR_ADMIN_FILTER_SPEC: FilterSpec<VendorAdminFilters> = {
  roleId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
};

export type VendorAdminListQuery = ListQuery<VendorAdminFilters>;

/**
 * `BaseController::indexSortableColumns()` — the base three plus the columns
 * that physically exist on `vendor_admins`.
 */
export const VENDOR_ADMIN_SORTABLE_COLUMNS = [
  'id',
  'created_at',
  'updated_at',
  'name',
  'email',
  'is_active',
] as const;

/** `VendorAdminController::indexFilters()`'s invite-list equivalent — `status` only. */
export interface VendorAdminInviteFilters {
  status: 'accepted' | 'revoked' | 'expired' | 'pending';
}

export const VENDOR_ADMIN_INVITE_FILTER_SPEC: FilterSpec<VendorAdminInviteFilters> = {
  status: (raw) =>
    raw === 'accepted' || raw === 'revoked' || raw === 'expired' || raw === 'pending'
      ? raw
      : undefined,
};

export type VendorAdminInviteListQuery = ListQuery<VendorAdminInviteFilters>;
