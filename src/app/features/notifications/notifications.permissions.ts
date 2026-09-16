import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Notifications carry **no permission keys** on this surface.
 *
 * `Modules/Notification/routes/vendor-api.php` wraps every route in a single
 * `auth:vendor-api` group with no `vendorPermission:` middleware, and
 * `Modules/Notification/config/` ships no `vendor_acl.php` for this module at
 * all. Every signed-in vendor admin reads their own inbox, marks items read,
 * and manages their own topic subscriptions — there is nothing to grant or
 * withhold.
 *
 * Concretely: the eight vendor routes are `GET /notifications`,
 * `GET /notifications/{id}`, `POST /notifications/{id}/mark-as-read`,
 * `POST /notifications/mark-all-as-read`, `GET /notifications/topics`,
 * `GET /notifications/subscriptions`, and the subscribe/unsubscribe pair.
 *
 * The platform admin's broadcast and moderation keys (`notifications.send`,
 * `notifications.resend`, `notifications.destroy`, …) belong to `admin-api`
 * and are absent from the generated vendor `PermissionKey` union, so
 * referencing one here would not compile.
 *
 * **Never gate the header bell, the inbox, or a subscription toggle.** This
 * file exists to record that decision, matching the tenant dashboard's own
 * documented rule for the same module. Its emptiness is the point.
 */
export const NOTIFICATION_PERMISSIONS = {} as const satisfies Record<string, PermissionKey>;
