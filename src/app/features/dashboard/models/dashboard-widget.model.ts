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

/**
 * The vendor widget keys — `DashboardService::KEYS['vendor-api']`, in
 * declaration order.
 *
 * The first five are the original scalar counters. The last five are the
 * **composite** keys added for the charts and tables on this screen: each one
 * returns a list or a series rather than a single figure, and each is computed
 * by its own repository method (the `VENDOR_COMPOSITE` map), not by slicing
 * `vendorMetrics()`.
 *
 * ⚠️ **A composite key may legitimately be missing.** A deployment predating
 * them answers `available: false` (or omits the entry from `summary`
 * entirely), which this screen renders as that tile's own "unavailable" state
 * rather than as a page error — see `DashboardWidgetsApiService.toSlice()`.
 */
export const DASHBOARD_WIDGET_KEYS = [
  'overview',
  'sales',
  'open_orders',
  'low_stock',
  'product_review',
  'sales_trend',
  'orders_by_status',
  'top_products',
  'recent_orders',
  'low_stock_items',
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

// ---------------------------------------------------------------------------
// Composite payloads
//
// Every member is optional for the same reason the scalar ones are: these are
// raw arrays built by `DashboardRepository`, with no `JsonResource` promising
// a key, so a field added or renamed between deployments must degrade to the
// em-dash rather than render `undefined`.
// ---------------------------------------------------------------------------

/** One bucket of the sales trend. `revenue` is a bcmath money string. */
export interface DashboardTrendPoint {
  readonly bucket?: string;
  readonly orders?: number;
  readonly revenue?: string;
}

/**
 * `sales_trend` — zero-filled buckets, hourly for `today` and daily for
 * `7d`/`30d`. `granularity` says which, so the screen can label the axis
 * without re-deriving it from the period.
 */
export interface DashboardSalesTrendData {
  readonly granularity?: 'hour' | 'day';
  readonly points?: readonly DashboardTrendPoint[];
}

/** `orders_by_status` — one entry per order status present in the period. */
export interface DashboardStatusBucket {
  readonly status?: string;
  readonly count?: number;
  readonly amount?: string;
}

export interface DashboardOrdersByStatusData {
  readonly items?: readonly DashboardStatusBucket[];
}

/**
 * `top_products` — the five best-selling products of the period by revenue.
 *
 * `name`/`sku` come from the **frozen `order_items` snapshots**, not the live
 * product row, so a line still reports after its product is deleted. That is
 * also why `product_id` may point at nothing: treat it as a soft reference and
 * only link when a row is actually reachable.
 */
export interface DashboardTopProduct {
  readonly product_id?: number;
  readonly name?: string | null;
  readonly sku?: string | null;
  readonly quantity?: number;
  readonly revenue?: string;
}

export interface DashboardTopProductsData {
  readonly items?: readonly DashboardTopProduct[];
}

/**
 * `recent_orders` — the eight newest orders carrying a line of this vendor's,
 * newest first. **Not** period-scoped: it is a "latest activity" feed, so it
 * reads the same whatever the period toggle says.
 *
 * Both money fields are declared because the backend may report either: an
 * order's `grand_total` (which on a multi-vendor order exceeds this vendor's
 * own share) or the vendor's own `vendor_total` slice of it. The screen
 * prefers `vendor_total` when present and labels the column accordingly, so a
 * vendor is never shown someone else's money under their own name.
 */
export interface DashboardRecentOrder {
  readonly id?: number;
  readonly order_number?: string | null;
  readonly status?: string;
  readonly payment_status?: string;
  readonly grand_total?: string;
  readonly vendor_total?: string;
  readonly customer?: string | null;
  readonly created_at?: string | null;
}

export interface DashboardRecentOrdersData {
  readonly items?: readonly DashboardRecentOrder[];
}

/**
 * `low_stock_items` — the named rows behind the `low_stock` counter, worst
 * first. `available` is the backend's own `on_hand - reserved`; it is not
 * recomputed here, so the tile and the counter can never disagree.
 */
export interface DashboardLowStockItem {
  readonly variant_id?: number;
  readonly product_id?: number;
  readonly product_name?: string | null;
  readonly variant_name?: string | null;
  readonly sku?: string | null;
  readonly on_hand?: number;
  readonly reserved?: number;
  readonly available?: number;
  readonly low_stock_threshold?: number;
}

export interface DashboardLowStockItemsData {
  readonly items?: readonly DashboardLowStockItem[];
}

export interface DashboardWidgetDataByKey {
  overview: DashboardOverviewData;
  sales: DashboardWidgetSliceData;
  open_orders: DashboardWidgetSliceData;
  low_stock: DashboardWidgetSliceData;
  product_review: DashboardWidgetSliceData;
  sales_trend: DashboardSalesTrendData;
  orders_by_status: DashboardOrdersByStatusData;
  top_products: DashboardTopProductsData;
  recent_orders: DashboardRecentOrdersData;
  low_stock_items: DashboardLowStockItemsData;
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
  /**
   * The composite keys. Optional at the type level, not out of caution but
   * because a backend that predates them genuinely omits them — and this
   * screen must still render its KPI row when that happens.
   */
  readonly sales_trend?: DashboardWidgetEnvelope<'sales_trend'>;
  readonly orders_by_status?: DashboardWidgetEnvelope<'orders_by_status'>;
  readonly top_products?: DashboardWidgetEnvelope<'top_products'>;
  readonly recent_orders?: DashboardWidgetEnvelope<'recent_orders'>;
  readonly low_stock_items?: DashboardWidgetEnvelope<'low_stock_items'>;
}

export function isDashboardWidgetKey(value: unknown): value is DashboardWidgetKey {
  return (DASHBOARD_WIDGET_KEYS as readonly unknown[]).includes(value);
}
