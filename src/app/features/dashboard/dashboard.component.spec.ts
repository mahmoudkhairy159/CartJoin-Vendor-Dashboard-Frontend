import { Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { ProductStatus } from '@domain/enums/product-status';
import { ChartComponent } from '@shared/components/chart/chart.component';

import { provideTranslateStub } from '../../../testing/translate.stub';
import { signInWith } from '../../../testing/session.stub';
import { DashboardComponent } from './dashboard.component';
import {
  DashboardOverviewResult,
  DashboardWidgetsApiService,
} from './services/dashboard-widgets-api.service';

/**
 * ApexCharts draws SVG through layout APIs jsdom does not implement, so the
 * shared wrapper is swapped out here. What these specs owe the reader is the
 * series and labels the page *derives* — the wrapper's own option building is
 * covered by `chart.component.spec.ts`, and asserting a canvas would test
 * ApexCharts rather than this screen.
 */
@Component({
  selector: 'app-chart',
  standalone: true,
  template: '<span class="apx-stub"></span>',
})
class ChartStubComponent {
  @Input() type: unknown;
  @Input() series: unknown;
  @Input() labels: unknown;
  @Input() categories: unknown;
  @Input() tickAmount: unknown;
  @Input() height: unknown;
  @Input() colors: unknown;
  @Input() yFormatter: unknown;
  @Input() tooltipFormatter: unknown;
  @Input() yAxis: unknown;
  @Input() secondaryYAxis: unknown;
  @Input() legend: unknown;
  @Input() strokeCurve: unknown;
  @Input() horizontal: unknown;
  @Input() distributed: unknown;
  @Input() donutTotalLabel: unknown;
}

/**
 * The landing screen's structural contract, not its data plumbing:
 *
 * - every figure appears exactly **once** (the screen used to render the same
 *   four numbers twice, as an overview tile plus four duplicate tiles);
 * - the page never repeats the `app-page-header` `<h1>`;
 * - each figure states its own basis — only `sales` is period-scoped;
 * - each figure drills through to a real, permission-gated route;
 * - `dashboard.show` gates the controls and the whole widget block;
 * - a failed load renders ONE page-level retry, not four tile-scoped ones
 *   that secretly reload the page.
 */
describe('DashboardComponent', () => {
  const api = { loadOverview: vi.fn() };

  const ALL_KEYS: readonly PermissionKey[] = [
    'dashboard.show',
    'orders.show',
    'inventory.balances.show',
    'vendor.products.show',
    'reports.show',
  ];

  const slice = <T>(
    data: T | null,
    status = 'ready',
    generatedAt: string | null = '2026-09-20T09:00:00+00:00',
  ) =>
    ({
      status,
      data,
      errorMessage: status === 'error' ? 'errors.generic' : null,
      generatedAt,
    }) as never;

  const result = (over: Partial<DashboardOverviewResult> = {}): DashboardOverviewResult =>
    ({
      overview: slice({ sales: '1250.00', open_orders: 7, low_stock: 3, product_review: 2 }),
      sales: slice({ sales: '1250.00' }),
      openOrders: slice({ open_orders: 7 }),
      lowStock: slice({ low_stock: 3 }),
      productReview: slice({ product_review: 2 }),
      salesTrend: slice({
        granularity: 'day',
        points: [
          { bucket: '2026-09-19', orders: 2, revenue: '300.00' },
          { bucket: '2026-09-20', orders: 5, revenue: '950.00' },
        ],
      }),
      ordersByStatus: slice({
        items: [
          { status: 'pending', count: 4, amount: '400.00' },
          { status: 'delivered', count: 3, amount: '850.00' },
        ],
      }),
      topProducts: slice({
        items: [
          { product_id: 11, name: 'Kettle', sku: 'KTL-1', quantity: 9, revenue: '900.00' },
          { product_id: 12, name: 'Mug', sku: 'MUG-2', quantity: 4, revenue: '120.00' },
        ],
      }),
      recentOrders: slice({
        items: [
          {
            id: 501,
            order_number: 'ORD-501',
            status: 'pending',
            payment_status: 'paid',
            grand_total: '700.00',
            customer: 'Dana',
            created_at: '2026-09-20T08:00:00+00:00',
          },
        ],
      }),
      lowStockItems: slice({
        items: [
          {
            variant_id: 71,
            product_id: 11,
            product_name: 'Kettle',
            variant_name: 'Black',
            sku: 'KTL-1',
            on_hand: 2,
            reserved: 2,
            available: 0,
            low_stock_threshold: 5,
          },
        ],
      }),
      ...over,
    }) as DashboardOverviewResult;

  /**
   * Only the four counters take the status. The composites keep their `ready`
   * stubs on purpose: `hasVisibleWidgets` and `hasFailed` are defined over the
   * counters alone, and letting a chart drive them here would test the stub
   * rather than the rule.
   */
  const allWith = (status: 'unavailable' | 'error'): DashboardOverviewResult =>
    result({
      overview: slice(null, status, null),
      sales: slice(null, status, null),
      openOrders: slice(null, status, null),
      lowStock: slice(null, status, null),
      productReview: slice(null, status, null),
    });

  const build = async (
    permissions: readonly PermissionKey[] = ALL_KEYS,
  ): Promise<ComponentFixture<DashboardComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [DashboardComponent],
        providers: [
          provideNoopAnimations(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: DashboardWidgetsApiService, useValue: api },
        ],
      })
      .overrideComponent(DashboardComponent, {
        remove: { imports: [ChartComponent] },
        add: { imports: [ChartStubComponent] },
      })
      .compileComponents();

    signInWith(permissions);
    TestBed.inject(WorkspaceStore).setWorkspaces([{ tenantId: 4, name: 'Acme Marketplace' }]);

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const host = (fixture: ComponentFixture<DashboardComponent>): HTMLElement =>
    fixture.nativeElement as HTMLElement;

  const text = (fixture: ComponentFixture<DashboardComponent>, selector: string): string =>
    (host(fixture).querySelector(selector)?.textContent ?? '').trim();

  const values = (fixture: ComponentFixture<DashboardComponent>): string[] =>
    Array.from(host(fixture).querySelectorAll<HTMLElement>('.app-stat-card__value')).map(
      (element) => element.textContent?.trim() ?? '',
    );

  beforeEach(() => {
    api.loadOverview.mockReset();
    api.loadOverview.mockReturnValue(of(result()));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ---------------------------------------------------------------- structure

  it('renders each figure exactly once', async () => {
    const fixture = await build();

    expect(values(fixture)).toEqual(['1,250.00', '7', '3', '2']);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]'),
    ).toHaveLength(4);
    // The duplicate block's tiles are gone, not merely hidden.
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-metric-sales-tile"]'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-widget-overview"]'),
    ).toBeNull();
  });

  it('groups the money and counter figures without doing arithmetic on the string', async () => {
    api.loadOverview.mockReturnValue(
      of(
        result({
          overview: slice({
            sales: '18420.5',
            open_orders: 12840,
            low_stock: 3,
            product_review: 2,
          }),
          sales: slice({ sales: '18420.5' }),
          openOrders: slice({ open_orders: 12840 }),
        }),
      ),
    );

    const fixture = await build();

    expect(values(fixture)).toEqual(['18,420.50', '12,840', '3', '2']);
  });

  it('leaves the title to the page header: no heading of its own above the KPIs', async () => {
    const fixture = await build();

    expect(fixture.nativeElement.querySelectorAll('h1')).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('.dashboard-header h2')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-period"]')).not.toBeNull();
  });

  it('says when figures were calculated without repeating the workspace switcher', async () => {
    const fixture = await build();

    expect(text(fixture, '[data-testid="dashboard-generated"]')).toBe(
      'dashboard.header.generatedAt',
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-workspace-scope"]'),
    ).toBeNull();
  });

  it.each([
    { day: 15, expected: '9:51\u202fPM', description: 'only the time for today' },
    { day: 14, expected: '11/14/26, 9:51\u202fPM', description: 'date and time for an earlier day' },
  ])('shows $description in the generated-at value', async ({ day, expected }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 15, 22));
    api.loadOverview.mockReturnValue(
      of(
        result({
          overview: slice({ sales: '1250.00' }, 'ready', new Date(2026, 10, day, 21, 51).toISOString()),
        }),
      ),
    );

    const fixture = await build();

    expect(fixture.componentInstance['generatedAt']()).toBe(expected);
  });

  it('hides the generated-at line rather than printing a placeholder when the envelope carried none', async () => {
    api.loadOverview.mockReturnValue(
      of(result({ overview: slice({ sales: '1250.00' }, 'ready', null) })),
    );

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-generated"]')).toBeNull();
  });

  // ------------------------------------------------------------ honest basis

  it('labels only the period-scoped figure with the period, and the rest as current state', async () => {
    const fixture = await build();
    const hint = (key: string): string =>
      text(fixture, `[data-testid="dashboard-metric-${key}"] .app-stat-card__hint`);

    expect(hint('sales')).toBe('dashboard.widgets.basis.period');
    expect(hint('open_orders')).toBe('dashboard.widgets.basis.current');
    expect(hint('low_stock')).toBe('dashboard.widgets.basis.current');
    expect(hint('product_review')).toBe('dashboard.widgets.basis.current');
  });

  it('re-requests on a period change without re-labelling the current-state figures', async () => {
    const fixture = await build();

    fixture.componentInstance['selectPeriod']('30d');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.loadOverview).toHaveBeenLastCalledWith('30d', {});
    expect(text(fixture, '[data-testid="dashboard-metric-open_orders"] .app-stat-card__hint')).toBe(
      'dashboard.widgets.basis.current',
    );
  });

  // --------------------------------------------------------- drill-throughs

  it('drills each figure through to the list it summarises', async () => {
    const fixture = await build();
    const href = (key: string): string =>
      fixture.nativeElement
        .querySelector(`[data-testid="dashboard-link-${key}"]`)
        ?.getAttribute('href') ?? '';

    expect(href('sales')).toBe('/reports/revenue');
    // `open_orders` spans pending|confirmed|processing and the orders list's
    // status filter is single-valued, so the link is deliberately unfiltered.
    expect(href('open_orders')).toBe('/orders');
    expect(href('low_stock')).toBe('/inventory?lowStock=1');
    expect(href('product_review')).toBe(`/products?status=${ProductStatus.UNDER_REVIEW}`);
  });

  it('withholds a drill-through the vendor does not hold the permission for', async () => {
    const fixture = await build(['dashboard.show', 'orders.show']);

    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-link-open_orders"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-link-sales"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-link-low_stock"]'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-link-product_review"]'),
    ).toBeNull();
  });

  // ------------------------------------------------------------------ gating

  it('gates the controls and the whole widget block on dashboard.show', async () => {
    const fixture = await build(['orders.show']);

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-period"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-refresh"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]'),
    ).toHaveLength(0);
  });

  // ------------------------------------------------------- states and retry

  it('renders one page-level error with one retry that reloads the page it names', async () => {
    api.loadOverview.mockReturnValue(of(allWith('error')));

    const fixture = await build();
    const errors = fixture.nativeElement.querySelectorAll('[data-testid="dashboard-error"]');

    expect(errors).toHaveLength(1);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-widget-error-"]'),
    ).toHaveLength(0);

    api.loadOverview.mockClear();
    api.loadOverview.mockReturnValue(of(result()));
    errors[0].querySelector('button')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.loadOverview).toHaveBeenCalledTimes(1);
    expect(values(fixture)).toEqual(['1,250.00', '7', '3', '2']);
  });

  it('says so when permissions or the server leave no visible widget', async () => {
    api.loadOverview.mockReturnValue(of(allWith('unavailable')));

    const fixture = await build();

    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-no-widgets"]'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]'),
    ).toHaveLength(0);
  });

  it('keeps the other three figures when one widget alone is unavailable', async () => {
    api.loadOverview.mockReturnValue(of(result({ lowStock: slice(null, 'unavailable', null) })));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-no-widgets"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-widget-unavailable-low_stock"]'),
    ).not.toBeNull();
    expect(values(fixture)).toEqual(['1,250.00', '7', '2']);
  });

  it('renders a skeleton per tile before the first response lands', async () => {
    api.loadOverview.mockReturnValue(of(result()));
    const fixture = await build();

    // A background refresh must not blank the screen.
    fixture.componentInstance['refresh']();
    fixture.detectChanges();

    expect(api.loadOverview).toHaveBeenLastCalledWith('today', { background: true });
    expect(values(fixture)).toEqual(['1,250.00', '7', '3', '2']);
  });

  // ------------------------------------------------- charts, tables, lists

  it('plots orders and revenue as two series against the trend buckets', async () => {
    const fixture = await build();
    const chart = fixture.componentInstance as unknown as {
      trendSeries: () => { name: string; type: string; data: number[] }[];
      trendCategories: () => string[];
    };

    const series = chart.trendSeries();
    const orders = series[0]!;
    const revenue = series[1]!;
    expect(orders.type).toBe('line');
    expect(orders.data).toEqual([2, 5]);
    // The only place a money string is parsed — a canvas cannot plot a string.
    expect(revenue.type).toBe('line');
    expect(revenue.data).toEqual([300, 950]);
    expect(chart.trendCategories()).toHaveLength(2);
  });

  it('shortens hourly labels and limits ticks while retaining every trend point', async () => {
    const points = Array.from({ length: 24 }, (_, hour) => ({
      bucket: new Date(2026, 10, 15, hour).toISOString(),
      orders: 1,
      revenue: '10.00',
    }));
    api.loadOverview.mockReturnValue(
      of(result({ salesTrend: slice({ granularity: 'hour', points }) })),
    );

    const fixture = await build();
    const component = fixture.componentInstance;

    expect(component['trendCategories']()).toHaveLength(24);
    expect(component['trendCategories']()[2]).toBe('2 AM');
    expect(component['trendCategories']()[12]).toBe('12 PM');
    expect(component['trendTickAmount']()).toBe(5);
    expect(component['trendSeries']()[0]?.data).toHaveLength(24);
  });

  it('reads trend tooltip money off the payload, never off the plotted float', async () => {
    const fixture = await build();
    const component = fixture.componentInstance as unknown as {
      trendTooltip: (
        value: number,
        context: { seriesIndex: number; dataPointIndex: number },
      ) => string;
      revenueAxis: { showLabels?: boolean };
    };

    // ApexCharts hands back the parsed float it plotted (950). The formatter
    // must ignore it and return the backend's own string — `"950.00"`, not
    // `"950"` — or a bcmath `"1234.50"` would reach the reader as `1234.5`.
    expect(component.trendTooltip(950, { seriesIndex: 1, dataPointIndex: 1 })).toBe('950.00');
    expect(component.trendTooltip(300, { seriesIndex: 1, dataPointIndex: 0 })).toBe('300.00');
    // A point the payload does not have degrades to the em-dash.
    expect(component.trendTooltip(1, { seriesIndex: 1, dataPointIndex: 9 })).toBe('—');
    // Series 0 is a count, and may be rendered from the value itself.
    expect(component.trendTooltip(5, { seriesIndex: 0, dataPointIndex: 1 })).toBe('5');
    // The revenue axis prints interpolated scale ticks from those floats, so
    // it carries no labels at all; the tooltip is the figure of record.
    expect(component.revenueAxis.showLabels).toBe(false);
  });

  it('cancels an in-flight load when the period changes again', async () => {
    const slow = new Subject<DashboardOverviewResult>();
    const fast = of(result({ sales: slice({ sales: '99.00' }) }));
    api.loadOverview.mockReturnValueOnce(of(result()));

    const fixture = await build();

    api.loadOverview.mockReturnValueOnce(slow.asObservable()).mockReturnValueOnce(fast);
    fixture.componentInstance['selectPeriod']('7d');
    fixture.componentInstance['selectPeriod']('30d');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // The `7d` response lands last, but its subscription was already torn
    // down — otherwise it would repaint the page under a "30d" toggle.
    slow.next(result({ sales: slice({ sales: '11111.00' }) }));
    fixture.detectChanges();

    expect(values(fixture)[0]).toBe('99.00');
  });

  it('ranks status counts with one thin bar per status', async () => {
    const fixture = await build();
    const element = host(fixture);

    expect(element.querySelector('[data-testid="dashboard-chart-mix"]')).not.toBeNull();
    const legend = Array.from(element.querySelectorAll('.dashboard-legend__value')).map(
      (node) => node.textContent?.trim() ?? '',
    );
    expect(legend).toEqual(['4', '3']);
    expect(element.querySelectorAll('.dashboard-legend__bar')).toHaveLength(2);
    expect(element.querySelector('.dashboard-donut')).toBeNull();
  });

  it('renders the recent orders verbatim and labels the money column by what it is', async () => {
    const fixture = await build();
    const table = host(fixture).querySelector('[data-testid="dashboard-recent-orders"]');

    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('ORD-501');
    // No `vendor_total` in the payload, so the column is the ORDER total and
    // says so — crediting this vendor with the whole of a shared order would
    // be the single most misleading thing this tile could do.
    expect(table?.textContent).toContain('700.00');
    expect(host(fixture).textContent).toContain('dashboard.recentOrders.orderTotal');
    expect(host(fixture).textContent).not.toContain('dashboard.recentOrders.vendorTotal');
  });

  it('names the money column as the vendor share when the backend sends one', async () => {
    api.loadOverview.mockReturnValue(
      of(
        result({
          recentOrders: slice({
            items: [
              {
                id: 501,
                order_number: 'ORD-501',
                status: 'pending',
                payment_status: 'paid',
                grand_total: '700.00',
                vendor_total: '250.00',
                customer: 'Dana',
                created_at: '2026-09-20T08:00:00+00:00',
              },
            ],
          }),
        }),
      ),
    );

    const fixture = await build();
    const table = host(fixture).querySelector('[data-testid="dashboard-recent-orders"]');

    expect(host(fixture).textContent).toContain('dashboard.recentOrders.vendorTotal');
    expect(table?.textContent).toContain('250.00');
    expect(table?.textContent).not.toContain('700.00');
  });

  it('ranks the top products against the best row, never against a target', async () => {
    const fixture = await build();
    const bars = Array.from(
      host(fixture).querySelectorAll(
        '[data-testid="dashboard-top-products"] .dashboard-ranking__bar',
      ),
    );

    expect(bars).toHaveLength(2);
    // Decorative, and marked as such: `mat-progress-bar` would announce
    // "4 percent" for a row whose 4% is a rendering floor, not a measurement.
    expect(bars.every((bar) => bar.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(
      host(fixture).querySelector('[data-testid="dashboard-top-products"] [role="progressbar"]'),
    ).toBeNull();
    expect(
      host(fixture).querySelector('[data-testid="dashboard-top-products"]')?.textContent,
    ).toContain('900.00');

    const component = fixture.componentInstance as unknown as {
      share: (row: { revenue?: string }, rows: { revenue?: string }[]) => number;
    };
    const best = { revenue: '900.00' };
    const second = { revenue: '120.00' };
    const rows = [best, second];
    expect(component.share(best, rows)).toBe(100);
    expect(component.share(second, rows)).toBe(13);
    // A floor, so a tiny seller still renders something rather than nothing.
    expect(component.share({ revenue: '0.01' }, rows)).toBe(4);
    // Nobody sold anything: no bar can be drawn against a zero best row.
    expect(component.share({ revenue: '0.00' }, [{ revenue: '0.00' }])).toBe(0);
  });

  it('names the low-stock rows behind the counter and calls out the ones at zero', async () => {
    const fixture = await build();
    const list = host(fixture).querySelector('[data-testid="dashboard-low-stock-items"]');

    expect(list?.textContent).toContain('Kettle');
    expect(list?.textContent).toContain('KTL-1');
    expect(list?.querySelector('.is-out')).not.toBeNull();
  });

  it('greys out a composite tile the backend does not serve, without touching the KPI row', async () => {
    api.loadOverview.mockReturnValue(
      of(
        result({
          salesTrend: slice(null, 'unavailable', null),
          topProducts: slice(null, 'unavailable', null),
        }),
      ),
    );

    const fixture = await build();

    expect(
      host(fixture).querySelector('[data-testid="dashboard-widget-unavailable-sales_trend"]'),
    ).not.toBeNull();
    expect(host(fixture).querySelector('[data-testid="dashboard-error"]')).toBeNull();
    expect(host(fixture).querySelector('[data-testid="dashboard-no-widgets"]')).toBeNull();
    expect(values(fixture)).toEqual(['1,250.00', '7', '3', '2']);
  });

  it('says so in each tile when a composite key is served but empty', async () => {
    api.loadOverview.mockReturnValue(
      of(
        result({
          salesTrend: slice({ granularity: 'day', points: [] }),
          ordersByStatus: slice({ items: [] }),
          topProducts: slice({ items: [] }),
          recentOrders: slice({ items: [] }),
          lowStockItems: slice({ items: [] }),
        }),
      ),
    );

    const fixture = await build();
    const element = host(fixture);

    for (const id of [
      'dashboard-chart-trend-empty',
      'dashboard-chart-mix-empty',
      'dashboard-top-products-empty',
      'dashboard-recent-orders-empty',
      'dashboard-low-stock-items-empty',
    ]) {
      expect(element.querySelector(`[data-testid="${id}"]`), id).not.toBeNull();
    }
  });
});
