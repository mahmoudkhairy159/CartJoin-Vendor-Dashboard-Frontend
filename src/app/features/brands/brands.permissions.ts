import { CatalogReferencePermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Brand/config/vendor_acl.php` — the vendor surface is read-only
 * (`GET brands`, `GET brands/{id}`, both behind `vendorPermission:brands.show`),
 * so `brands.show` is the only declared key. It lives in the additive
 * `CatalogReferencePermissionKey` block of `permission-keys.ts` rather than the
 * main `PermissionKey` union (see that file's tail comment).
 */
export const BRAND_PERMISSIONS = {
  show: 'brands.show',
} as const satisfies Record<string, CatalogReferencePermissionKey>;
