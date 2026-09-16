import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Product/config/vendor_acl.php` — five keys, verified against
 * `Modules/Product/App/Http/Controllers/Vendor/ProductController`'s
 * middleware:
 *
 * ```php
 * vendorPermission:vendor.products.show     -> index, show
 * vendorPermission:vendor.products.create   -> store
 * vendorPermission:vendor.products.update   -> update
 * vendorPermission:vendor.products.submit   -> submitForReview
 * vendorPermission:vendor.products.destroy  -> destroy
 * ```
 *
 * `submit` is its own grant, unlike the tenant surface's `publish` (which
 * piggybacks on `update`): a vendor role can be allowed to edit its own
 * drafts without being allowed to send them for review, or vice versa.
 */
export const PRODUCT_PERMISSIONS = {
  show: 'vendor.products.show',
  create: 'vendor.products.create',
  update: 'vendor.products.update',
  destroy: 'vendor.products.destroy',
  submit: 'vendor.products.submit',
} as const satisfies Record<string, PermissionKey>;
