// ---------------------------------------------------------------------------
// HAND-CORRECTED — this was originally generated as an int-backed enum
// (`ALL: 1, CUSTOM: 2`), which does not match the real wire values.
// `StoreVendorRoleRequest`/`UpdateVendorRoleRequest` validate `permission_type`
// with `in:all,custom` (confirmed lowercase against the tenant dashboard's
// sibling model, `TenantRolePermissionType`, which is string-backed the same
// way) — a numeric `1`/`2` would fail that rule outright. Regenerate via
// `bun run gen:types` once the vendor codegen mode lands, at which point this
// file should come back out string-backed and this comment can be deleted.
// Source: Modules/VendorAdmin/App/Enums/VendorRolePermissionType.php  (backed by string)
// ---------------------------------------------------------------------------

export const VendorRolePermissionType = {
  ALL: 'all',
  CUSTOM: 'custom',
} as const;

export type VendorRolePermissionType = (typeof VendorRolePermissionType)[keyof typeof VendorRolePermissionType];

export const VendorRolePermissionTypeValues: readonly VendorRolePermissionType[] = Object.values(VendorRolePermissionType);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const VendorRolePermissionTypeLabels: Record<VendorRolePermissionType, string> = {
  [VendorRolePermissionType.ALL]: 'All',
  [VendorRolePermissionType.CUSTOM]: 'Custom',
};

export function isVendorRolePermissionType(value: unknown): value is VendorRolePermissionType {
  return (VendorRolePermissionTypeValues as readonly unknown[]).includes(value);
}
