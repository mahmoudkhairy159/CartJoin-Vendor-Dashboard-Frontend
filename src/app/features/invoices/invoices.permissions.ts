import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Invoice/routes/vendor-api.php` — a single `GET /invoices` route,
 * gated by a single key. No show/detail route and no PDF download endpoint
 * exist anywhere on this guard.
 */
export const INVOICE_PERMISSIONS = {
  show: 'invoices.show',
} as const satisfies Record<string, PermissionKey>;
