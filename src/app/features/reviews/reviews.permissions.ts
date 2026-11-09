import { PermissionKey } from '@core/authorization/permission-keys';

/** Review and Q&A permissions from `Modules/Review/config/vendor_acl.php`. */
export const REVIEW_PERMISSIONS = {
  show: 'reviews.show',
  respond: 'reviews.respond',
} as const satisfies Record<string, PermissionKey>;
