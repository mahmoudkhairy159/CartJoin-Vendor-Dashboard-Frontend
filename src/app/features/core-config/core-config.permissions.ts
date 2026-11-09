import { ReferenceSurfacePermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Core/config/vendor_acl.php` — three declared, real ACL keys, each
 * enforced by its own `vendorPermission:` middleware (`ColorController`,
 * `TagController`, `CoreConfigController`). From the additive
 * `ReferenceSurfacePermissionKey` block in `permission-keys.ts`.
 */
export const CORE_CONFIG_PERMISSIONS = {
  colorsShow: 'vendor.colors.show',
  tagsShow: 'vendor.tags.show',
  configsShow: 'vendor.configs.show',
} as const satisfies Record<string, ReferenceSurfacePermissionKey>;

export const CORE_CONFIG_PAGE_PERMISSIONS = Object.values(CORE_CONFIG_PERMISSIONS);
