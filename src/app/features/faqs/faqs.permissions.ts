import { ReferenceSurfacePermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Faqs/config/vendor_acl.php` — two declared, real ACL keys, each
 * enforced by its own `vendorPermission:` middleware
 * (`FaqController`/`FaqCategoryController`). Both come from the additive
 * `ReferenceSurfacePermissionKey` block appended to `permission-keys.ts`
 * (kept out of the main `PermissionKey` union so that shared file needed no
 * edit beyond its own append-only block — see that file's tail comment).
 */
export const FAQ_PERMISSIONS = {
  show: 'faqs.show',
  categoriesShow: 'faq-categories.show',
} as const satisfies Record<string, ReferenceSurfacePermissionKey>;
