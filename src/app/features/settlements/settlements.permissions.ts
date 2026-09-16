import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/SettlementPayout/config/vendor_acl.php` — the vendor surface is
 * read-only by construction (no write routes exist at all). The dead
 * `settlements.export` key that used to appear in this config was removed by
 * a prior backend fix; `POST /settlements/export` is gated by
 * `settlements.show` alone.
 */
export const SETTLEMENT_PERMISSIONS = {
  show: 'settlements.show',
} as const satisfies Record<string, PermissionKey>;

/**
 * `Modules/SettlementPayout/config/vendor_acl.php` — payouts are a separate
 * top-level path (`/payouts`), gated by their own single read key.
 */
export const PAYOUT_PERMISSIONS = {
  show: 'payouts.show',
} as const satisfies Record<string, PermissionKey>;
