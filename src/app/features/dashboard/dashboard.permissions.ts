import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Dashboard/routes/vendor-api.php` exposes a single route,
 * `dashboard/widgets/{key}`, gated by `vendorPermission:dashboard.show`. Every
 * widget on this screen is read-only telemetry behind that one grant — there
 * is no per-widget permission on the backend, so there is only one key here.
 */
export const DASHBOARD_PERMISSIONS = {
  show: 'dashboard.show',
} as const satisfies Record<string, PermissionKey>;
