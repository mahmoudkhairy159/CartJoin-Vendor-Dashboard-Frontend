/**
 * `GET /api/vendor/v1/dashboard/widgets/{key}?period=today|7d|30d` and
 * `GET /api/vendor/v1/dashboard/summary?period=…` —
 * `vendorPermission:dashboard.show`.
 *
 * Verified against `Modules/Dashboard/App/Services/DashboardService.php` and
 * `DashboardRepository::vendorMetrics()` in the Laravel backend:
 *
 * - Every widget response — per-key and, per widget, inside the aggregate —
 *   is a **cached envelope**, not a bare payload: `{ key, period, available,
 *   data, generated_at, cache_ttl_seconds }`. `widget()` builds this shape for
 *   both endpoints; the aggregate (`vendorSummary()`) is a fan-out over the
 *   same `widget()` call, re-keyed, so its five values have the identical
 *   envelope shape as the five per-key calls.
 * - `available` is real and drives an in-band "unavailable" state — the
 *   service always emits `true` today, but it is part of the contract.
 * - `DashboardRepository::vendorMetrics()` returns exactly four scalar
 *   fields — `sales` (bcmath 2dp money string, `payment_status='paid'` lines,
 *   period-scoped by `created_at >=`), `open_orders` (integer count, current
 *   state — orders in `pending|confirmed|processing`, not period-scoped),
 *   `low_stock` (integer count, current state) and `product_review` (integer
 *   count of the vendor's products at status `5`, current state). There are
 *   **no list/array fields on this guard** — `DashboardService::slice()` cuts
 *   `overview`'s widget key down to `['revenue']`/`['orders','open_orders']`/
 *   etc. on other guards, but the vendor slice map (`'sales' => ['sales']`,
 *   `'open_orders' => ['open_orders']`, `'low_stock' => ['low_stock']`,
 *   `'product_review' => ['product_review']`) only ever narrows to one scalar
 *   key each. `overview` is the one key left unsliced (`DashboardService::data()`
 *   returns `$all` unsliced when `$key === 'overview'`), so **`overview.data`
 *   already carries all four fields combined** — the other four widgets exist
 *   for symmetry/individual refresh, not because they carry anything
 *   `overview` lacks.
 */

/** The five vendor widget keys — `DashboardService::KEYS['vendor-api']`, in declaration order. */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
  'sales',
  'open_orders',
  'low_stock',
  'product_review',
] as const;

export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

/** `today|7d|30d` — `DashboardService::PERIODS`. */
export const DASHBOARD_PERIODS = ['today', '7d', '30d'] as const;

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

/** The controller's `period` fallback when the param is omitted. */
export const DEFAULT_DASHBOARD_PERIOD: DashboardPeriod = 'today';

export function isDashboardPeriod(value: unknown): value is DashboardPeriod {
  return (DASHBOARD_PERIODS as readonly unknown[]).includes(value);
}

/**
 * `DashboardRepository::vendorMetrics()`, returned whole. `overview.data` is
 * this full shape; the other four keys are single-field slices of it (see the
 * class doc), so every narrow widget's `data` is also typed as a `Partial` of
 * this same interface rather than four near-duplicate one-field types.
 *
 * Every member stays optional: the payload is a raw array with no
 * `JsonResource` guaranteeing a key, and `overview.data` on an older/newer
 * deployment may not carry every field.
 */
export interface DashboardVendorMetrics {
  /** Paid revenue in the period. A bcmath 2dp money string; never parsed. */
  readonly sales?: string;
  /** Current-state count — `pending|confirmed|processing`, not period-scoped. */
  readonly open_orders?: number;
  /** Current-state count — at or below the low-stock threshold. */
  readonly low_stock?: number;
  /** Current-state count — the vendor's products at status `5`. */
  readonly product_review?: number;
}

/** `overview`'s `data` — the unsliced `vendorMetrics()` result. */
export type DashboardOverviewData = DashboardVendorMetrics;

/** `sales`/`open_orders`/`low_stock`/`product_review`'s `data` — a one-field slice of it. */
export type DashboardWidgetSliceData = DashboardVendorMetrics;

export interface DashboardWidgetDataByKey {
  overview: DashboardOverviewData;
  sales: DashboardWidgetSliceData;
  open_orders: DashboardWidgetSliceData;
  low_stock: DashboardWidgetSliceData;
  product_review: DashboardWidgetSliceData;
}

/**
 * The cached envelope `DashboardService::widget()` builds for every key, on
 * both the per-key endpoint and (per-widget) inside the `summary` aggregate.
 */
export interface DashboardWidgetEnvelope<K extends DashboardWidgetKey = DashboardWidgetKey> {
  readonly key: K;
  readonly period: DashboardPeriod;
  /**
   * The service always emits `true` today, but it is part of the contract —
   * honour it as an in-band "unavailable" tile rather than assuming data is
   * present.
   */
  readonly available: boolean;
  readonly data: DashboardWidgetDataByKey[K];
  readonly generated_at: string;
  /** `config('dashboard.cache_ttl_seconds', 300)`. */
  readonly cache_ttl_seconds: number;
}

/**
 * `GET /dashboard/summary?period=…` — `DashboardService::vendorSummary()`.
 * A fan-out over the same `widget()` call the per-key endpoint uses, re-keyed
 * by widget key; every value is the identical envelope shape as a per-key
 * response, not a flattened composite.
 */
export interface DashboardVendorSummary {
  readonly overview: DashboardWidgetEnvelope<'overview'>;
  readonly sales: DashboardWidgetEnvelope<'sales'>;
  readonly open_orders: DashboardWidgetEnvelope<'open_orders'>;
  readonly low_stock: DashboardWidgetEnvelope<'low_stock'>;
  readonly product_review: DashboardWidgetEnvelope<'product_review'>;
}

export function isDashboardWidgetKey(value: unknown): value is DashboardWidgetKey {
  return (DASHBOARD_WIDGET_KEYS as readonly unknown[]).includes(value);
}
