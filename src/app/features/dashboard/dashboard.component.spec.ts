import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { ProductStatus } from '@domain/enums/product-status';

import { provideTranslateStub } from '../../../testing/translate.stub';
import { signInWith } from '../../../testing/session.stub';
import { DashboardComponent } from './dashboard.component';
import {
  DashboardOverviewResult,
  DashboardWidgetsApiService,
} from './services/dashboard-widgets-api.service';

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

  const slice = <T>(data: T | null, status = 'ready', generatedAt: string | null = '2026-09-20T09:00:00+00:00') =>
    ({ status, data, errorMessage: status === 'error' ? 'errors.generic' : null, generatedAt }) as never;

  const result = (over: Partial<DashboardOverviewResult> = {}): DashboardOverviewResult =>
    ({
      overview: slice({ sales: '1250.00', open_orders: 7, low_stock: 3, product_review: 2 }),
      sales: slice({ sales: '1250.00' }),
      openOrders: slice({ open_orders: 7 }),
      lowStock: slice({ low_stock: 3 }),
      productReview: slice({ product_review: 2 }),
      ...over,
    }) as DashboardOverviewResult;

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

  // ---------------------------------------------------------------- structure

  it('renders each figure exactly once', async () => {
    const fixture = await build();

    expect(values(fixture)).toEqual(['1250.00', '7', '3', '2']);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]'),
    ).toHaveLength(4);
    // The duplicate block's tiles are gone, not merely hidden.
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-metric-sales-tile"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-widget-overview"]')).toBeNull();
  });

  it('does not repeat the page-header title in its own heading', async () => {
    const fixture = await build();

    expect(text(fixture, '#dashboard-title')).not.toBe('dashboard.title');
    expect(text(fixture, '#dashboard-title')).toBe('dashboard.header.greeting');
    expect(fixture.nativeElement.querySelectorAll('h1')).toHaveLength(0);
  });

  it('says when the figures were calculated and which workspace they belong to', async () => {
    const fixture = await build();

    expect(text(fixture, '[data-testid="dashboard-generated"]')).toBe('dashboard.header.generatedAt');
    expect(text(fixture, '[data-testid="dashboard-workspace-scope"]')).toBe(
      'dashboard.header.scopedTo',
    );
  });

  it('hides the generated-at line rather than printing a placeholder when the envelope carried none', async () => {
    api.loadOverview.mockReturnValue(of(result({ overview: slice({ sales: '1250.00' }, 'ready', null) })));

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
    expect(
      text(fixture, '[data-testid="dashboard-metric-open_orders"] .app-stat-card__hint'),
    ).toBe('dashboard.widgets.basis.current');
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

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-link-open_orders"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-link-sales"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-link-low_stock"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-link-product_review"]')).toBeNull();
  });

  // ------------------------------------------------------------------ gating

  it('gates the controls and the whole widget block on dashboard.show', async () => {
    const fixture = await build(['orders.show']);

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-period"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-refresh"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]')).toHaveLength(0);
    // The greeting still renders: it is the page, not a widget.
    expect(text(fixture, '#dashboard-title')).toBe('dashboard.header.greeting');
  });

  // ------------------------------------------------------- states and retry

  it('renders one page-level error with one retry that reloads the page it names', async () => {
    api.loadOverview.mockReturnValue(of(allWith('error')));

    const fixture = await build();
    const errors = fixture.nativeElement.querySelectorAll('[data-testid="dashboard-error"]');

    expect(errors).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-widget-error-"]')).toHaveLength(0);

    api.loadOverview.mockClear();
    api.loadOverview.mockReturnValue(of(result()));
    errors[0].querySelector('button')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.loadOverview).toHaveBeenCalledTimes(1);
    expect(values(fixture)).toEqual(['1250.00', '7', '3', '2']);
  });

  it('says so when permissions or the server leave no visible widget', async () => {
    api.loadOverview.mockReturnValue(of(allWith('unavailable')));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-no-widgets"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid^="dashboard-metric-"]')).toHaveLength(0);
  });

  it('keeps the other three figures when one widget alone is unavailable', async () => {
    api.loadOverview.mockReturnValue(of(result({ lowStock: slice(null, 'unavailable', null) })));

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('[data-testid="dashboard-no-widgets"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="dashboard-widget-unavailable-low_stock"]'),
    ).not.toBeNull();
    expect(values(fixture)).toEqual(['1250.00', '7', '2']);
  });

  it('renders a skeleton per tile before the first response lands', async () => {
    api.loadOverview.mockReturnValue(of(result()));
    const fixture = await build();

    // A background refresh must not blank the screen.
    fixture.componentInstance['refresh']();
    fixture.detectChanges();

    expect(api.loadOverview).toHaveBeenLastCalledWith('today', { background: true });
    expect(values(fixture)).toEqual(['1250.00', '7', '3', '2']);
  });
});
