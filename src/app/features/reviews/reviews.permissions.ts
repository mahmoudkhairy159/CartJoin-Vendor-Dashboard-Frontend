import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Review/config/vendor_acl.php` — two declared ACL keys.
 *
 * **Cosmetic only.** Neither `Modules/Review/routes/vendor-api.php` nor
 * `Modules/Review/App/Http/Controllers/Vendor/{ReviewResponseController,
 * ProductAnswerController}.php` applies a `vendorPermission:` middleware to
 * any of the four vendor Review/Q&A routes — only `auth:vendor-api` gates
 * them. Assigning or removing these keys on a custom vendor role has **no
 * effect** on whether the underlying endpoint can be called. `*appHasPermission`
 * usage against these keys in this feature exists for UI consistency with the
 * ACL catalogue only — never treat it as real access control, and do not
 * "fix" this by adding backend enforcement (out of scope).
 *
 * `reviews.respond` also gates answering a question — Q&A has no permission
 * keys of its own on the vendor guard.
 */
export const REVIEW_PERMISSIONS = {
  show: 'reviews.show',
  respond: 'reviews.respond',
} as const satisfies Record<string, PermissionKey>;
