import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, switchMap } from 'rxjs';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ThemeService } from '@core/preferences/theme.service';
import { OrderStatus } from '@domain/enums/order-status';
import { ProductStatus } from '@domain/enums/product-status';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { orderStatusLabels, orderStatusVariant } from '@features/orders/pages/order-views';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { ChartColorRole, chartColors } from '@shared/charts/chart-colors.util';
import { ChartAxisSeries, ChartAxisSpec, ChartComponent, ChartValueSeries } from '@shared/components/chart/chart.component';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

import { DashboardTileComponent, DashboardTileStatus } from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_PERIODS,
  DEFAULT_DASHBOARD_PERIOD,
  DashboardLowStockItem,
  DashboardPeriod,
  DashboardRecentOrder,
  DashboardTopProduct,
  DashboardWidgetKey,
} from './models/dashboard-widget.model';
import {
  DashboardOverviewResult,
  DashboardWidgetSlice,
  DashboardWidgetsApiService,
} from './services/dashboard-widgets-api.service';

/** A tile's own status derives from its slice, or `loading` before the first response lands. */
function tileStatus(slice: DashboardWidgetSlice<DashboardWidgetKey> | undefined): DashboardTileStatus {
  if (!slice) {
    return 'loading';
  }
  return slice.status;
}

/**
 * One KPI's drill-through: where the figure's own list lives, and the key the
 * vendor must hold to be offered it.
 *
 * Every destination below was verified against `app.routes.ts` **and** the
 * target list's own filter spec before it was added — a link that 404s, 403s
 * or silently drops its filter is worse than no link:
 *
 * - `sales` → `/reports/revenue`. `reportsRoutes` redirects `''` to `revenue`
 *   and matches `:type`, gated on `reports.show`.
 * - `open_orders` → `/orders`, gated on `orders.show`. **Deliberately
 *   unfiltered**: `open_orders` counts `pending|confirmed|processing`, but
 *   `ORDER_FILTER_SPEC.status` is a single-valued enum parser
 *   (`enumQueryValue(OrderStatusValues)`), so no query string can express the
 *   three-status set. Passing one of them would land the reader on a list that
 *   does not add up to the number they clicked.
 * - `low_stock` → `/inventory?lowStock=1`. `INVENTORY_FILTER_SPEC.lowStock` is
 *   `zeroOrOneQueryValue`, so the list reads this straight off the URL; gated
 *   on `inventory.balances.show`.
 * - `product_review` → `/products?status=5`. The figure counts the vendor's
 *   **products at `ProductStatus.UNDER_REVIEW`** — it is not a customer-review
 *   count, so `/reviews` would be the wrong destination and is **rejected**.
 *   `PRODUCT_FILTER_SPEC.status` parses the enum from the URL; gated on
 *   `vendor.products.show`.
 */
interface KpiLink {
  /** Mutable by type, frozen by convention: `routerLink` takes `any[] | string`. */
  readonly route: string[];
  readonly queryParams: Record<string, string | number> | null;
  readonly labelKey: string;
  readonly permission: PermissionKey;
}

/** Stable module-level const: templates may only bind class members (AOT). */
const KPI_LINKS: Record<'sales' | 'openOrders' | 'lowStock' | 'productReview', KpiLink> = {
  sales: {
    route: ['/reports', 'revenue'],
    queryParams: null,
    labelKey: 'dashboard.links.sales',
    permission: REPORT_PERMISSIONS.show,
  },
  openOrders: {
    route: ['/orders'],
    queryParams: null,
    labelKey: 'dashboard.links.openOrders',
    permission: ORDER_PERMISSIONS.show,
  },
  lowStock: {
    route: ['/inventory'],
    queryParams: { lowStock: 1 },
    labelKey: 'dashboard.links.lowStock',
    permission: INVENTORY_PERMISSIONS.balancesShow,
  },
  productReview: {
    route: ['/products'],
    queryParams: { status: ProductStatus.UNDER_REVIEW },
    labelKey: 'dashboard.links.productReview',
    permission: PRODUCT_PERMISSIONS.show,
  },
};

/**
 * The vendor landing screen, over `Modules/Dashboard/routes/vendor-api.php`.
 *
 * **One request.** `GET dashboard/summary` fans out to every vendor widget key
 * and returns them together, so the screen makes one call and each tile still
 * gets its own `ready`/`unavailable` state from its own envelope's `available`
 * flag — see `DashboardWidgetsApiService`.
 *
 * **Four figures, then the shape behind them.** The KPI row answers "how much,
 * how many, right now"; everything under it answers "and how did that happen":
 * a sales trend, the order mix, the eight most recent orders, the five
 * best-selling products and the low-stock rows behind the low-stock counter.
 * Each figure is rendered exactly once — the backend returns the same four
 * numbers twice (`overview.data` is `vendorMetrics()` unsliced and the four
 * narrow keys are one-field slices of that same query), and this screen spends
 * `overview` only on the header's `generated_at`.
 *
 * **Each figure states its own basis.** `sales`, the trend, the status mix and
 * the top products are period-scoped; `open_orders`, `low_stock`,
 * `product_review` and the recent-orders feed are current state and read the
 * same whatever the period toggle says. Every tile says which it is on its own
 * face rather than relying on the toggle to imply it.
 *
 * **Retry is page-level, and says so.** One HTTP call backs every slice, so a
 * transport failure is shared and a per-tile retry control would misrepresent
 * its own scope. A failed load renders one error state with one retry, above
 * the row, instead of one per tile.
 *
 * **A missing composite key is a tile state, not a page failure.** The five
 * chart/table keys are newer than the four counters; a backend that does not
 * serve them answers `available: false`, which greys out that tile alone.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonToggleModule,
    RouterLink,
    TranslatePipe,
    HasPermissionDirective,
    ChartComponent,
    DashboardTileComponent,
    DataTableComponent,
    DataTableCellDirective,
    StatCardComponent,
    StatusChipComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly api = inject(DashboardWidgetsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly i18n = inject(I18nService);
  private readonly theme = inject(ThemeService);

  /**
   * Read-only, for the scope line. A vendor can be approved on several tenant
   * marketplaces and every figure on this page belongs to exactly one of them,
   * so the header names it. The store is never mutated from here — switching
   * workspaces is the header's job.
   */
  protected readonly workspace = inject(WorkspaceStore);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly periods = DASHBOARD_PERIODS;
  protected readonly links = KPI_LINKS;

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: this is a landing screen, not a filtered list view,
   * and `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardPeriod>(DEFAULT_DASHBOARD_PERIOD);

  private readonly result = signal<DashboardOverviewResult | null>(null);

  protected readonly isLoading = computed(() => this.result() === null);

  protected readonly salesStatus = computed(() => tileStatus(this.result()?.sales));
  protected readonly openOrdersStatus = computed(() => tileStatus(this.result()?.openOrders));
  protected readonly lowStockStatus = computed(() => tileStatus(this.result()?.lowStock));
  protected readonly productReviewStatus = computed(() => tileStatus(this.result()?.productReview));
  protected readonly salesTrendStatus = computed(() => tileStatus(this.result()?.salesTrend));
  protected readonly ordersByStatusStatus = computed(() => tileStatus(this.result()?.ordersByStatus));
  protected readonly topProductsStatus = computed(() => tileStatus(this.result()?.topProducts));
  protected readonly recentOrdersStatus = computed(() => tileStatus(this.result()?.recentOrders));
  protected readonly lowStockItemsStatus = computed(() => tileStatus(this.result()?.lowStockItems));

  protected readonly salesData = computed(() => this.result()?.sales.data ?? null);
  protected readonly openOrdersData = computed(() => this.result()?.openOrders.data ?? null);
  protected readonly lowStockData = computed(() => this.result()?.lowStock.data ?? null);
  protected readonly productReviewData = computed(() => this.result()?.productReview.data ?? null);

  /**
   * The load failed, for every tile at once (one request backs them all). The
   * page renders a single error with a single retry rather than nine copies of
   * the same message.
   *
   * Only the four **counters** are consulted. A composite key reporting
   * `unavailable` is a deployment gap, not a failure, and a composite key
   * cannot fail on its own — they share the counters' request.
   */
  protected readonly hasFailed = computed(() =>
    this.kpiSlices().some((slice) => slice.status === 'error'),
  );

  protected readonly errorMessage = computed(
    () => this.kpiSlices().find((slice) => slice.status === 'error')?.errorMessage ?? 'errors.generic',
  );

  /**
   * Every widget reporting `available: false` leaves an empty shell — say so
   * rather than rendering four blank cards. `loading` counts as visible, so
   * the first paint is the skeleton row, not the empty state.
   */
  protected readonly hasVisibleWidgets = computed(() => {
    const slices = this.kpiSlices();
    return slices.length === 0 || slices.some((slice) => slice.status !== 'unavailable');
  });

  /** The signed-in vendor admin's first name, for the greeting; `null` falls back to the plain title. */
  protected readonly greetingName = computed(() => {
    const name = this.session.vendorAdmin()?.name?.trim() ?? '';
    return name.split(/\s+/)[0] || null;
  });

  /**
   * When the backend computed these figures — **not** "now". Every widget is
   * cached (`config('dashboard.cache_ttl_seconds', 300)`), so a fresh load can
   * legitimately be showing five-minute-old numbers; `overview` carries the
   * envelope this page reads it from. `null` hides the line entirely rather
   * than printing an em-dash beside a word like "as of".
   */
  protected readonly generatedAt = computed(() => {
    const value = this.result()?.overview.generatedAt;
    if (typeof value !== 'string' || value === '') {
      return null;
    }
    const formatted = formatBackendUtcDateTime(value, this.locale, 'short', '');
    return formatted === '' ? null : formatted;
  });

  // ------------------------------------------------------------------
  // Sales trend — orders as columns, revenue as an area on its own axis
  // ------------------------------------------------------------------

  private readonly trendPoints = computed(() => this.result()?.salesTrend?.data?.points ?? []);

  protected readonly hasTrend = computed(() => this.trendPoints().length > 0);

  /**
   * Two series against two axes: a count and a money figure share no unit, and
   * plotting them on one axis would flatten whichever is smaller into the
   * baseline.
   *
   * `revenue` is the one place on this screen a money string is passed through
   * `Number()`. A canvas cannot plot a string, and the plotted pixel is not the
   * figure of record — every money value the reader actually reads (the KPI,
   * the tooltip, the tables) is still the backend's string, byte for byte.
   */
  protected readonly trendSeries = translatedComputed<ChartAxisSeries>(() => [
    {
      name: this.i18n.instant('dashboard.charts.orders'),
      type: 'column',
      data: this.trendPoints().map((point) => point.orders ?? 0),
    },
    {
      name: this.i18n.instant('dashboard.charts.revenue'),
      type: 'area',
      data: this.trendPoints().map((point) => Number(point.revenue ?? 0)),
    },
  ]);

  protected readonly trendCategories = computed(() =>
    this.trendPoints().map((point) => this.bucketLabel(point.bucket)),
  );

  protected readonly trendColors: readonly ChartColorRole[] = ['primary', 'positive'];

  /** Counts are whole; the axis must not invent `1.5 orders`. */
  protected readonly wholeNumber = (value: number): string => String(Math.round(value));

  /**
   * Its presence is what moves the revenue series onto the opposite edge —
   * and `showLabels: false` is what keeps the money rule intact while it does.
   *
   * A value axis prints *interpolated scale ticks*, derived from the parsed
   * floats, not the figures the backend sent: `"1234.50"` would appear as
   * `1234.5` and `"0.10"` as `0.1`. Those are displayed money computed from a
   * JS number, which this codebase does not do. The axis therefore carries no
   * labels; the exact strings live in the tooltip, which reads them straight
   * off the payload (see {@link trendTooltip}), and the period total is the
   * sales KPI directly above the chart.
   */
  protected readonly revenueAxis: ChartAxisSpec = { showLabels: false };

  /**
   * Tooltip values, by series.
   *
   * Series 1 is revenue, and it looks its figure up **by data-point index in
   * the payload** rather than formatting the number ApexCharts hands back —
   * that number is the parsed float the canvas plotted, and printing it would
   * put a float-derived money value in front of the reader. Series 0 is a
   * count and is safe to render from the value itself.
   */
  protected readonly trendTooltip = (
    value: number,
    context: { readonly seriesIndex: number; readonly dataPointIndex: number },
  ): string => {
    if (context.seriesIndex !== 1) {
      return String(Math.round(value));
    }
    return this.money(this.trendPoints()[context.dataPointIndex]?.revenue);
  };

  // ------------------------------------------------------------------
  // Order mix — a donut, with the legend rendered as HTML
  // ------------------------------------------------------------------

  protected readonly orderStatusBuckets = computed(
    () => this.result()?.ordersByStatus?.data?.items ?? [],
  );

  protected readonly orderStatusSeries = computed<ChartValueSeries>(() =>
    this.orderStatusBuckets().map((bucket) => bucket.count ?? 0),
  );

  protected readonly orderStatusLabelsList = translatedComputed(() => {
    const labels = orderStatusLabels(this.i18n);
    return this.orderStatusBuckets().map((bucket) => labels[bucket.status ?? ''] ?? bucket.status ?? '');
  });

  protected readonly orderStatusRoles = computed<readonly ChartColorRole[]>(() =>
    this.orderStatusBuckets().map((bucket) => statusRole(bucket.status)),
  );

  protected readonly orderStatusTotal = computed(() =>
    this.orderStatusBuckets().reduce((sum, bucket) => sum + (bucket.count ?? 0), 0),
  );

  /**
   * The hex behind each legend swatch. ApexCharts paints on a canvas, so the
   * donut's own colours come from `resolveChartColors`; the HTML legend has to
   * resolve the same roles itself or the two drift apart in dark mode.
   *
   * The `void` read of the theme is what makes this re-resolve when the
   * appearance flips — `chartColors()` reads CSS custom properties off the
   * document and is invisible to the signal graph on its own.
   */
  protected readonly orderStatusColors = computed(() => {
    void this.theme.state().appearance;
    const palette = chartColors();
    return this.orderStatusRoles().map((role) => palette[role]);
  });

  protected readonly ordersLink = ['/orders'];
  protected readonly ordersPermission = ORDER_PERMISSIONS.show;
  protected readonly inventoryLink = ['/inventory'];
  protected readonly inventoryQueryParams = { lowStock: 1 };
  protected readonly inventoryPermission = INVENTORY_PERMISSIONS.balancesShow;

  // ------------------------------------------------------------------
  // Top products — a ranking, not a table: five rows of name + share bar
  // ------------------------------------------------------------------

  protected readonly topProducts = computed(() => this.result()?.topProducts?.data?.items ?? []);

  // ------------------------------------------------------------------
  // Recent orders
  // ------------------------------------------------------------------

  protected readonly recentOrders = computed(() => this.result()?.recentOrders?.data?.items ?? []);

  protected readonly orderStatusLabelMap = translatedComputed(() => orderStatusLabels(this.i18n));

  protected readonly orderStatusVariant = orderStatusVariant;

  /**
   * The money column's header depends on what the backend actually sent: the
   * vendor's own share of each order, or the whole order's total. On a
   * multi-vendor order those differ, and labelling the second as if it were
   * the first would credit this vendor with another's revenue.
   */
  protected readonly recentOrderTotalIsVendorShare = computed(() =>
    this.recentOrders().some((order) => typeof order.vendor_total === 'string'),
  );

  protected readonly recentOrderColumns = translatedComputed<
    readonly DataTableColumn<DashboardRecentOrder>[]
  >(() => [
    {
      key: 'order_number',
      header: this.i18n.instant('orders.columns.number'),
      rowLink: true,
      reference: (row) => ({ type: 'order' as const, id: row.id ?? null }),
    },
    {
      key: 'customer',
      header: this.i18n.instant('orders.columns.buyer'),
      cell: (row) => row.customer ?? this.emptyValue(),
    },
    { key: 'status', header: this.i18n.instant('orders.columns.status') },
    {
      key: 'total',
      header: this.i18n.instant(
        this.recentOrderTotalIsVendorShare()
          ? 'dashboard.recentOrders.vendorTotal'
          : 'dashboard.recentOrders.orderTotal',
      ),
      align: 'end',
    },
    {
      key: 'created_at',
      header: this.i18n.instant('orders.columns.placedAt'),
      cell: (row) =>
        row.created_at
          ? formatBackendUtcDateTime(row.created_at, this.locale, 'short', this.emptyValue())
          : this.emptyValue(),
    },
  ]);

  // ------------------------------------------------------------------
  // Low stock rows
  // ------------------------------------------------------------------

  protected readonly lowStockItems = computed(() => this.result()?.lowStockItems?.data?.items ?? []);

  /**
   * Load requests, funnelled through one `switchMap`.
   *
   * Independent `subscribe` calls raced: toggling `today → 30d` quickly left
   * two requests in flight and whichever settled last won, so a slow `today`
   * response could repaint the page under a toggle reading "30d". `switchMap`
   * cancels the outgoing one, so the visible period and the visible figures
   * cannot disagree.
   */
  private readonly loadRequests = new Subject<{ background?: boolean }>();

  constructor() {
    this.loadRequests
      .pipe(
        switchMap((options) => this.api.loadOverview(this.period(), options)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => this.result.set(result),
        // Unreachable in practice: `loadOverview()` maps a transport failure
        // onto every slice as an `error` status rather than throwing, so this
        // observable never errors. Kept only so a manual subscribe never
        // silently swallows a future regression of that guarantee.
        error: () => this.result.set(null),
      });

    this.load();
  }

  /** `mat-button-toggle` hands back the raw value; the union keeps it honest. */
  protected selectPeriod(period: DashboardPeriod): void {
    if (period === this.period()) {
      return;
    }
    this.period.set(period);
    this.load();
  }

  /** Manual refresh, in the background — no reason to blank the whole screen for a re-pull. */
  protected refresh(): void {
    this.load({ background: true });
  }

  /**
   * The page-level retry. Named for what it does: one request backs the whole
   * screen, so this reloads the whole screen — there is no smaller unit to
   * retry, and no control on this page claims otherwise.
   */
  protected retry(): void {
    this.load();
  }

  // ------------------------------------------------------------------
  // Values — every read degrades to the shared em-dash rather than
  // rendering `undefined` for a field an older/newer deployment lacks.
  // ------------------------------------------------------------------

  /** `sales` — a bcmath money string; never parsed. */
  protected money(value: string | undefined): string {
    return typeof value === 'string' && value !== '' ? value : this.emptyValue();
  }

  /** `open_orders` / `low_stock` / `product_review` — integer counts. */
  protected counter(value: number | undefined): string {
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : this.emptyValue();
  }

  protected emptyValue(): string {
    return '—';
  }

  /** The vendor's own share when the backend sends it, the order total otherwise. */
  protected recentOrderTotal(order: DashboardRecentOrder): string {
    return this.money(order.vendor_total ?? order.grand_total);
  }

  protected productLabel(product: DashboardTopProduct): string {
    return product.name?.trim() || product.sku?.trim() || this.emptyValue();
  }

  protected stockLabel(item: DashboardLowStockItem): string {
    const product = item.product_name?.trim() ?? '';
    const variant = item.variant_name?.trim() ?? '';
    if (product && variant) {
      return `${product} · ${variant}`;
    }
    return product || variant || item.sku?.trim() || this.emptyValue();
  }

  /**
   * How wide this row's bar should be, as a percentage of the best row.
   *
   * Floored at 4% so a genuinely tiny seller still renders a visible sliver
   * rather than nothing at all, and guarded against a zero or non-numeric best
   * row (every product could have sold nothing).
   */
  protected share(product: DashboardTopProduct, rows: readonly DashboardTopProduct[]): number {
    const best = Number(rows[0]?.revenue ?? 0);
    const value = Number(product.revenue ?? 0);
    if (!Number.isFinite(best) || best <= 0 || !Number.isFinite(value)) {
      return 0;
    }
    return Math.max(4, Math.round((value / best) * 100));
  }

  /** A stock row is out, not merely low, when nothing is sellable. */
  protected isOutOfStock(item: DashboardLowStockItem): boolean {
    return (item.available ?? 0) <= 0;
  }

  // ------------------------------------------------------------------
  // Loading
  // ------------------------------------------------------------------

  /**
   * The four counters. The composites are not among them: they may be absent
   * on an older backend, and letting an absent chart decide the page is empty
   * would hide four figures that did arrive.
   */
  private kpiSlices(): ReadonlyArray<DashboardWidgetSlice<DashboardWidgetKey>> {
    const result = this.result();
    return result
      ? [result.sales, result.openOrders, result.lowStock, result.productReview]
      : [];
  }

  /**
   * A trend bucket's axis label.
   *
   * The backend sends the bucket as the string its own `bucketExpression()`
   * produced (`YYYY-MM-DD HH:00` hourly, `YYYY-MM-DD` daily). It is rendered
   * through the locale when it parses and verbatim when it does not — a label
   * the reader cannot place is still better than the em-dash, and inventing a
   * date from an unparseable string would be worse than both.
   */
  private bucketLabel(bucket: string | undefined): string {
    if (!bucket) {
      return '';
    }
    const hourly = this.result()?.salesTrend?.data?.granularity === 'hour';
    const formatted = formatBackendUtcDateTime(
      bucket,
      this.locale,
      hourly ? 'shortTime' : 'shortDate',
      '',
    );
    return formatted === '' ? bucket : formatted;
  }

  private load(options: { background?: boolean } = {}): void {
    if (!options.background) {
      this.result.set(null);
    }

    this.loadRequests.next(options);
  }
}

/**
 * The chart colour an order status paints with.
 *
 * Deliberately mirrors `orderStatusVariant()`'s chip tones rather than
 * inventing a second scheme: a reader who has learned that `delivered` is
 * green in the status column must not meet a different green — or a different
 * hue entirely — in the donut beside it.
 */
function statusRole(status: string | undefined): ChartColorRole {
  switch (status) {
    case OrderStatus.DELIVERED:
      return 'positive';
    case OrderStatus.SHIPPED:
      return 'info';
    case OrderStatus.PROCESSING:
    case OrderStatus.CONFIRMED:
      return 'progress';
    case OrderStatus.PENDING:
      return 'primary';
    case OrderStatus.REFUND_REQUESTED:
      return 'caution';
    case OrderStatus.CANCELLED:
    case OrderStatus.REFUNDED:
      return 'muted';
    default:
      return 'muted';
  }
}
