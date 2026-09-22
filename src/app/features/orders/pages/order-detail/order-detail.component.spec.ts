import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { Order } from '@domain/models/order.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrdersApiService } from '../../services/orders-api.service';
import { OrderDetailComponent } from './order-detail.component';
import { UpdateOrderStatusDialogComponent } from './update-status-dialog.component';

describe('OrderDetailComponent', () => {
  const api = { show: vi.fn(), updateStatus: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const order = (overrides: Partial<Order> = {}): Order =>
    ({
      id: 7,
      tenant_id: 1,
      vendor_id: 1,
      order_number: 'ORD-7',
      status: OrderStatus.PROCESSING,
      payment_status: OrderPaymentStatus.PAID,
      shipping_status: null,
      subtotal: '100.00',
      discount_total: '0.00',
      coupon_discount: '0.00',
      tax_total: '0.00',
      shipping_total: '0.00',
      grand_total: '250.00',
      currency_id: 1,
      coupon_code: null,
      placed_at: '2026-01-02T00:00:00+00:00',
      buyer_name: 'Buyer One',
      shipping_address: null,
      items: [
        {
          id: 11,
          order_id: 7,
          variant_id: null,
          product_id: 42,
          product_name: 'Snapshot Name',
          variant_name: null,
          sku: 'SKU-11',
          unit_price: '50.00',
          unit_discount: '0.00',
          tax_amount: '0.00',
          quantity: 2,
          line_total: '100.00',
          image_url: null,
        },
      ],
      status_history: [],
      created_at: '2026-01-02T00:00:00+00:00',
      updated_at: '2026-01-02T00:00:00+00:00',
      ...overrides,
    }) as Order;

  const build = async (tab?: string): Promise<ComponentFixture<OrderDetailComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(tab ? { tab } : {}));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [OrderDetailComponent],
        providers: [
          provideRouter([
            { path: 'orders', children: [] },
            { path: 'products/:id', children: [] },
          ]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: OrdersApiService, useValue: api },
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ id: '7' })),
              queryParamMap: queryParamMap$.asObservable(),
            },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(OrderDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.updateStatus.mockReset();
    api.show.mockReturnValue(of(order()));
  });

  // The page is a header + horizontal tabs composition, like every other
  // detail screen here — not one long stacked column.
  it('renders the order as tabs, labelled with counts from the loaded payload', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const tabs = host.querySelector('[data-testid="order-detail-tabs"]');
    expect(tabs).not.toBeNull();

    const labels = Array.from(host.querySelectorAll('.mat-mdc-tab .mdc-tab__text-label')).map(
      (label) => label.textContent?.trim() ?? '',
    );
    // The 4 page tabs + the order-scoped related lists (refunds/returns/
    // shipments/commissions) that `relatedDetailTabs('order', …)` appends.
    expect(labels.length).toBe(8);
    expect(labels[0]).toContain('orders.detail.tabs.overview');
    // One line item, no address, no history.
    expect(labels[1]).toContain('1');
    expect(labels[2]).toContain('0');
    expect(labels[3]).toContain('0');
  });

  // A6: the hand-rolled <table> is gone; the lines render through
  // app-data-table, which owns the contained scroll and the mobile card stack.
  it('renders the line items through app-data-table, with no raw table left', async () => {
    const fixture = await build('items');
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('table.order-detail__table')).toBeNull();
    expect(host.textContent).toContain('Snapshot Name');
    expect(host.textContent).toContain('SKU-11');
  });

  // The product link must survive the migration: the NAME is a checkout
  // snapshot projected verbatim, the link only carries navigation.
  it('keeps the product entity link around the snapshotted item name', async () => {
    const fixture = await build('items');
    const link = fixture.nativeElement.querySelector(
      'app-data-table app-entity-link a',
    ) as HTMLAnchorElement | null;

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/products/42');
    expect(link?.textContent).toContain('Snapshot Name');
  });

  it('gives the embedded line table an accessible name', async () => {
    const fixture = await build('items');
    const table = fixture.nativeElement.querySelector('app-data-table table');

    expect(table?.getAttribute('aria-label')).toBe('orders.detail.items');
  });

  // A tab nobody opens is never stamped, so nothing outside Overview may be
  // in the DOM on first paint.
  it('stamps only the default tab body', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="order-whole-totals"]')).not.toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
  });

  // The backend ships the WHOLE order's totals while `items` is vendor-scoped,
  // so the totals block sits next to a table of this vendor's lines only.
  // Without this notice a vendor reads grand_total as their own payout.
  it('says the totals cover the full order, not this vendor s share', async () => {
    const fixture = await build();
    const notice = fixture.nativeElement.querySelector(
      '[data-testid="order-totals-scope-notice"]',
    ) as HTMLElement | null;

    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain('orders.totals.wholeOrderNotice');
  });

  // The vendor-scoped figures are `whenLoaded('items')` on the backend, so an
  // absent field means "not computed", never zero. Rendering a 0.00 here would
  // misstate the vendor's earnings, so the block is omitted entirely.
  it('omits the vendor totals block when the backend did not compute it', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="order-vendor-totals"]')).toBeNull();
    expect(host.querySelector('[data-testid="order-whole-totals"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="order-totals-scope-notice"]')?.textContent).toContain(
      'orders.totals.wholeOrderNotice',
    );
  });

  // Both scopes ship: the vendor's own share (summed over their lines) and the
  // whole multi-vendor order. They deliberately do not reconcile, so each gets
  // its own labelled block and the notice explains why.
  it('renders the vendor share and the whole order as two labelled blocks', async () => {
    api.show.mockReturnValue(
      of(
        order({
          vendor_subtotal: '100.00',
          vendor_discount_total: '0.00',
          vendor_tax_total: '15.00',
          vendor_total: '115.00',
          currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
        }),
      ),
    );

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const vendorBlock = host.querySelector('[data-testid="order-vendor-totals"]');
    const wholeBlock = host.querySelector('[data-testid="order-whole-totals"]');

    expect(vendorBlock).not.toBeNull();
    expect(wholeBlock).not.toBeNull();

    // The vendor's own total, not the order's.
    expect(vendorBlock?.textContent).toContain('115.00');
    expect(vendorBlock?.textContent).not.toContain('250.00');
    // The order's grand total stays in its own block.
    expect(wholeBlock?.textContent).toContain('250.00');

    expect(host.querySelector('[data-testid="order-totals-scope-notice"]')?.textContent).toContain(
      'orders.totals.bothScopesNotice',
    );
  });

  // The currency embed is whenLoaded; when it is present every figure carries
  // its code so the reader is not guessing the unit.
  it('renders money with the order currency code when it was loaded', async () => {
    api.show.mockReturnValue(
      of(
        order({
          vendor_total: '115.00',
          currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
        }),
      ),
    );

    const fixture = await build();

    expect(fixture.nativeElement.textContent).toContain('EGP');
  });

  // The lifecycle action acts on the whole record and must stay reachable from
  // the header — parking it in a lazily stamped tab hides it behind a click.
  it('offers the status change from the header, not from a tab body', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const action = host.querySelector('[data-testid="order-status-action"]');

    expect(action).not.toBeNull();
    expect(host.querySelector('app-detail-header [data-testid="order-status-action"]')).not.toBeNull();
    // The form moved into the dialog; nothing is left on the page.
    expect(host.querySelector('[data-testid="order-status-target"]')).toBeNull();
  });

  // Only the legal, vendor-permitted moves are offered, and they are handed to
  // the dialog rather than re-derived there.
  it('opens the status dialog with the legal transitions for the current status', async () => {
    const fixture = await build();
    const dialog = TestBed.inject(MatDialog);
    const open = vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of(null),
    } as never);

    fixture.componentInstance.openStatusDialog();

    expect(open).toHaveBeenCalledOnce();
    const [component, config] = open.mock.calls[0] as [
      unknown,
      { data: { orderNumber: string; transitions: readonly OrderStatus[] } },
    ];
    expect(component).toBe(UpdateOrderStatusDialogComponent);
    expect(config.data.orderNumber).toBe('ORD-7');
    // `processing` may only move to `shipped` for a vendor admin.
    expect(config.data.transitions).toEqual([OrderStatus.SHIPPED]);
  });

  // A confirmed move is applied straight away and the record is re-read, so
  // the page shows the status the server actually settled on.
  it('applies the confirmed move and reloads the order', async () => {
    const fixture = await build();
    api.updateStatus.mockReturnValue(of(undefined));
    const dialog = TestBed.inject(MatDialog);
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of({ status: OrderStatus.SHIPPED, comment: 'Handed to courier' }),
    } as never);

    fixture.componentInstance.openStatusDialog();

    expect(api.updateStatus).toHaveBeenCalledWith(
      7,
      { status: OrderStatus.SHIPPED, comment: 'Handed to courier' },
      expect.anything(),
    );
    expect(api.show).toHaveBeenCalledTimes(2);
  });

  // No shipments, returns, refunds or invoices tab: no vendor list endpoint
  // filters by order id and the payload embeds none of them.
  it('exposes only the tabs the show payload can fill', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'items',
      'shipping',
      'timeline',
    ]);
  });

  it('renders the timeline tab with an empty state when nothing was recorded', async () => {
    const fixture = await build('timeline');
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="order-history-empty"]')).not.toBeNull();
  });
});
