import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';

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
 * The vendor landing screen, over `Modules/Dashboard/routes/vendor-api.php`.
 *
 * **One request.** `GET dashboard/summary` fans out to the same five widget
 * keys the granular endpoint exposes and returns them together, so the screen
 * makes one call and each tile still gets its own `ready`/`unavailable`/`error`
 * state from its own envelope's `available` flag — see
 * `DashboardWidgetsApiService`.
 *
 * **`overview` already carries every figure.** `DashboardRepository::vendorMetrics()`
 * returns `sales`, `open_orders`, `low_stock` and `product_review` together,
 * and `overview.data` is that result unsliced — the other four widgets are
 * one-field slices of the exact same query, kept for symmetry and independent
 * refresh, not because they carry anything the overview tile lacks. The
 * overview tile therefore renders all four numbers from `overview` alone; the
 * other four tiles exist so an operator can retry just one figure.
 *
 * Only `sales` is period-scoped (`created_at >=` the period start, paid
 * lines only); `open_orders`, `low_stock` and `product_review` are current
 * state and read the same regardless of the period toggle — the UI does not
 * imply otherwise.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonToggleModule, TranslatePipe, DashboardTileComponent, StatCardComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly api = inject(DashboardWidgetsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissionKeys = DASHBOARD_PERMISSIONS;
  protected readonly periods = DASHBOARD_PERIODS;

  /**
   * Client-side and constrained to the three backend values. Kept in a signal
   * rather than the URL: this is a landing screen, not a filtered list view,
   * and `today` is the controller's own default, so there is nothing to share.
   */
  protected readonly period = signal<DashboardPeriod>(DEFAULT_DASHBOARD_PERIOD);

  private readonly result = signal<DashboardOverviewResult | null>(null);

  protected readonly isLoading = computed(() => this.result() === null);

  protected readonly overviewStatus = computed(() => tileStatus(this.result()?.overview));
  protected readonly salesStatus = computed(() => tileStatus(this.result()?.sales));
  protected readonly openOrdersStatus = computed(() => tileStatus(this.result()?.openOrders));
  protected readonly lowStockStatus = computed(() => tileStatus(this.result()?.lowStock));
  protected readonly productReviewStatus = computed(() => tileStatus(this.result()?.productReview));

  protected readonly overviewErrorMessage = computed(
    () => this.result()?.overview.errorMessage ?? 'errors.generic',
  );
  protected readonly salesErrorMessage = computed(
    () => this.result()?.sales.errorMessage ?? 'errors.generic',
  );
  protected readonly openOrdersErrorMessage = computed(
    () => this.result()?.openOrders.errorMessage ?? 'errors.generic',
  );
  protected readonly lowStockErrorMessage = computed(
    () => this.result()?.lowStock.errorMessage ?? 'errors.generic',
  );
  protected readonly productReviewErrorMessage = computed(
    () => this.result()?.productReview.errorMessage ?? 'errors.generic',
  );

  protected readonly overviewData = computed(() => this.result()?.overview.data ?? null);
  protected readonly salesData = computed(() => this.result()?.sales.data ?? null);
  protected readonly openOrdersData = computed(() => this.result()?.openOrders.data ?? null);
  protected readonly lowStockData = computed(() => this.result()?.lowStock.data ?? null);
  protected readonly productReviewData = computed(() => this.result()?.productReview.data ?? null);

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

  protected retry(): void {
    this.load({ background: true });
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
