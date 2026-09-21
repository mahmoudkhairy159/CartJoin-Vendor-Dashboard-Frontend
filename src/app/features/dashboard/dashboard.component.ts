import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { ProductStatus } from '@domain/enums/product-status';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

import { DashboardTileComponent, DashboardTileStatus } from './components/dashboard-tile/dashboard-tile.component';
import { DASHBOARD_PERMISSIONS } from './dashboard.permissions';
import {
  DASHBOARD_PERIODS,
  DEFAULT_DASHBOARD_PERIOD,
  DashboardPeriod,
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
 * **One request.** `GET dashboard/summary` fans out to the same five widget
 * keys the granular endpoint exposes and returns them together, so the screen
 * makes one call and each tile still gets its own `ready`/`unavailable` state
 * from its own envelope's `available` flag — see `DashboardWidgetsApiService`.
 *
 * **One KPI row, four figures, each rendered exactly once.** The backend
 * returns the same four numbers twice — `overview.data` is
 * `DashboardRepository::vendorMetrics()` unsliced, and `sales`/`open_orders`/
 * `low_stock`/`product_review` are one-field slices of that identical query —
 * and this screen used to render both, so a vendor's landing page was eight
 * tiles showing four numbers. It now renders the four narrow keys as a single
 * Tagus KPI row (the admin dashboard's composition) and spends `overview` on
 * the one thing the narrow keys cannot give: the header's `generated_at`.
 *
 * **Each figure states its own basis.** Only `sales` is period-scoped
 * (`created_at >=` the period start, paid lines only); `open_orders`,
 * `low_stock` and `product_review` are current state and read the same
 * whatever the period toggle says. The period toggle therefore labels the
 * sales tile alone; the other three say so on their own face.
 *
 * **Retry is page-level, and says so.** One HTTP call backs all five slices,
 * so a transport failure is shared by every tile and a per-tile retry control
 * would misrepresent its own scope. A failed load renders one error state with
 * one retry, above the row, instead of four identical tile errors.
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
    DashboardTileComponent,
    StatCardComponent,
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

  protected readonly salesData = computed(() => this.result()?.sales.data ?? null);
  protected readonly openOrdersData = computed(() => this.result()?.openOrders.data ?? null);
  protected readonly lowStockData = computed(() => this.result()?.lowStock.data ?? null);
  protected readonly productReviewData = computed(() => this.result()?.productReview.data ?? null);

  /**
   * The load failed, for every tile at once (one request backs them all). The
   * page renders a single error with a single retry rather than four copies of
   * the same message.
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

  constructor() {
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

  // ------------------------------------------------------------------
  // Loading
  // ------------------------------------------------------------------

  /** The four figures the row renders. `overview` is not among them — see the class doc. */
  private kpiSlices(): ReadonlyArray<DashboardWidgetSlice<DashboardWidgetKey>> {
    const result = this.result();
    return result
      ? [result.sales, result.openOrders, result.lowStock, result.productReview]
      : [];
  }

  private load(options: { background?: boolean } = {}): void {
    if (!options.background) {
      this.result.set(null);
    }

    this.api
      .loadOverview(this.period(), options)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.result.set(result),
        // Unreachable in practice: `loadOverview()` maps a transport failure
        // onto every slice as an `error` status rather than throwing, so this
        // observable never errors. Kept only so a manual subscribe never
        // silently swallows a future regression of that guarantee.
        error: () => this.result.set(null),
      });
  }
}
