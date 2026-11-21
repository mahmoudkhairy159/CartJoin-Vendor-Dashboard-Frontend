import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { ApiError } from '@core/models/api-error.model';
import {
  DEFAULT_DASHBOARD_PERIOD,
  DashboardPeriod,
  DashboardVendorSummary,
  DashboardWidgetDataByKey,
  DashboardWidgetEnvelope,
  DashboardWidgetKey,
} from '../models/dashboard-widget.model';

/** Per-call knobs. Only the background flag varies in practice. */
export interface DashboardOverviewRequestOptions {
  /** Opt the request out of the global loading bar for a manual refresh. */
  readonly background?: boolean;
}

/** Per-widget outcome — a widget failing must never blank the other four tiles. */
export type DashboardWidgetLoadStatus = 'ready' | 'unavailable' | 'error';

export interface DashboardWidgetSlice<K extends DashboardWidgetKey> {
  readonly status: DashboardWidgetLoadStatus;
  readonly data: DashboardWidgetDataByKey[K] | null;
  readonly errorMessage: string | null;
  /**
   * The envelope's `generated_at` — the instant the backend computed these
   * figures, which is **not** "now": every widget is cached for
   * `config('dashboard.cache_ttl_seconds', 300)`, so a freshly loaded screen
   * can legitimately be showing five-minute-old numbers. Surfaced so the page
   * can say when the figures are from rather than implying they are live.
   * `null` whenever there is no envelope (unavailable, or a failed request).
   */
  readonly generatedAt: string | null;
}

/** The whole screen's payload: one slice per vendor widget key. */
export interface DashboardOverviewResult {
  readonly overview: DashboardWidgetSlice<'overview'>;
  readonly sales: DashboardWidgetSlice<'sales'>;
  readonly openOrders: DashboardWidgetSlice<'open_orders'>;
  readonly lowStock: DashboardWidgetSlice<'low_stock'>;
  readonly productReview: DashboardWidgetSlice<'product_review'>;
  /**
   * The composite slices behind the charts and tables. A backend that does
   * not serve them yet leaves each one `unavailable`, which is a per-tile
   * state — the KPI row above still renders.
   */
  readonly salesTrend: DashboardWidgetSlice<'sales_trend'>;
  readonly ordersByStatus: DashboardWidgetSlice<'orders_by_status'>;
  readonly topProducts: DashboardWidgetSlice<'top_products'>;
  readonly recentOrders: DashboardWidgetSlice<'recent_orders'>;
  readonly lowStockItems: DashboardWidgetSlice<'low_stock_items'>;
}

/** A `data: null` slice for `status`, typed to whichever key the call site names. */
function errorSlice<K extends DashboardWidgetKey>(
  status: DashboardWidgetLoadStatus,
  message: string,
): DashboardWidgetSlice<K> {
  return { status, data: null, errorMessage: message, generatedAt: null };
}

/**
 * The vendor Dashboard surface — `Modules/Dashboard/routes/vendor-api.php`:
 * `GET dashboard/widgets/{key}?period=…` (granular) and
 * `GET dashboard/summary?period=…` (aggregate), both gated by
 * `vendorPermission:dashboard.show`.
 *
 * **One public method, `loadOverview()`.** Now that the aggregate endpoint has
 * landed, this issues a single `GET dashboard/summary` call rather than five
 * parallel per-key calls — the per-key endpoint remains available (and this
 * service still exposes the same per-widget slice shape) for a future
 * granular-refresh use case, but the landing screen no longer needs five
 * round trips for numbers `vendorSummary()` already returns together.
 *
 * **A widget's own `available: false` — or an entry missing from the
 * response — never blanks the others.** Each of the five keys is turned into
 * its own {@link DashboardWidgetSlice} independently.
 */
@Injectable({ providedIn: 'root' })
export class DashboardWidgetsApiService {
  private readonly api = inject(ApiClient);

  loadOverview(
    period: DashboardPeriod = DEFAULT_DASHBOARD_PERIOD,
    options: DashboardOverviewRequestOptions = {},
  ): Observable<DashboardOverviewResult> {
    return this.api
      .get<DashboardVendorSummary>('dashboard/summary', {
        params: toQueryParams({ period }),
        ...(options.background
          ? { context: new HttpContext().set(SKIP_GLOBAL_LOADING, true) }
          : {}),
      })
      .pipe(
        map(
          (summary): DashboardOverviewResult => ({
            overview: this.toSlice(summary?.overview),
            sales: this.toSlice(summary?.sales),
            openOrders: this.toSlice(summary?.open_orders),
            lowStock: this.toSlice(summary?.low_stock),
            productReview: this.toSlice(summary?.product_review),
            salesTrend: this.toSlice(summary?.sales_trend),
            ordersByStatus: this.toSlice(summary?.orders_by_status),
            topProducts: this.toSlice(summary?.top_products),
            recentOrders: this.toSlice(summary?.recent_orders),
            lowStockItems: this.toSlice(summary?.low_stock_items),
          }),
        ),
        catchError((error: ApiError) => {
          // One request backs the whole screen now, so a failure here is
          // shared by every tile — mirrored onto every slice rather than
          // rendering a single top-level error with blank cards. Built per-key
          // (rather than one shared literal reused ten times) so each slice
          // keeps its own `K`, matching `DashboardOverviewResult`'s per-key
          // shape.
          //
          // **Always `error`, including on a 404.** The per-key endpoint maps
          // 404 to `unavailable` because there it means "this deployment does
          // not serve this widget". On the aggregate it means the endpoint
          // itself is gone, and mapping it to `unavailable` made every slice
          // unavailable at once — which the page renders as "none of the
          // dashboard figures are available on this workspace", i.e. it told
          // the vendor a fact about their marketplace when the truth was a
          // broken request. An error with a retry is the honest reading.
          const status: DashboardWidgetLoadStatus = 'error';
          const message = apiErrorMessage(error);
          return of<DashboardOverviewResult>({
            overview: errorSlice<'overview'>(status, message),
            sales: errorSlice<'sales'>(status, message),
            openOrders: errorSlice<'open_orders'>(status, message),
            lowStock: errorSlice<'low_stock'>(status, message),
            productReview: errorSlice<'product_review'>(status, message),
            salesTrend: errorSlice<'sales_trend'>(status, message),
            ordersByStatus: errorSlice<'orders_by_status'>(status, message),
            topProducts: errorSlice<'top_products'>(status, message),
            recentOrders: errorSlice<'recent_orders'>(status, message),
            lowStockItems: errorSlice<'low_stock_items'>(status, message),
          });
        }),
      );
  }

  /** An envelope's `available` flag drives the in-band "unavailable" state; a missing entry does too. */
  private toSlice<K extends DashboardWidgetKey>(
    envelope: DashboardWidgetEnvelope<K> | undefined,
  ): DashboardWidgetSlice<K> {
    if (!envelope || !envelope.available) {
      return { status: 'unavailable', data: null, errorMessage: null, generatedAt: null };
    }

    return {
      status: 'ready',
      data: envelope.data,
      errorMessage: null,
      generatedAt: typeof envelope.generated_at === 'string' ? envelope.generated_at : null,
    };
  }
}
