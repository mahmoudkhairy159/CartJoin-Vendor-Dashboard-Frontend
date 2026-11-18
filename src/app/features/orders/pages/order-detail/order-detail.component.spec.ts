import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { Order } from '@domain/models/order.model';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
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
      payable_total: '250.00',
      gift_card_total: '0.00',
      wallet_total: '0.00',
      external_payment_due: '250.00',
      refunded_total: '0.00',
      paid_at: null,
      currency_id: 1,
      coupon_code: null,
      invoice_id: null,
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
      payments: [],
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
          { provide: CurrencyLookupService, useValue: { codes: () => of(new Map()) } },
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
    // The 5 page tabs + the order-scoped related lists (refunds/returns/
    // shipments/commissions) that `relatedDetailTabs('order', …)` appends.
    expect(labels.length).toBe(9);
    expect(labels[0]).toContain('orders.detail.tabs.overview');
    // One line item, no address, no history, no payments.
    expect(labels[1]).toContain('1');
    expect(labels[2]).toContain('0');
    expect(labels[3]).toContain('0');
    expect(labels[4]).toContain('0');
  });

  // A6: the lines render through app-data-table, which owns the contained
  // scroll and the mobile card stack.
  it('renders the line items through app-data-table, with no raw table left', async () => {
    const fixture = await build('items');
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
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

    expect(table?.getAttribute('aria-label')).toBe('orders.detail.tabs.items');
  });

  // A tab nobody opens is never stamped. The default Overview tab now carries
  // the line-items table inline (the overview redesign embeds `#itemsContent`),
  // so on first paint exactly one data-table exists — the items one — and no
  // other tab body (timeline, payments, addresses) is stamped.
  it('stamps only the default tab body', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-order-detail-summary')).not.toBeNull();
    const tables = Array.from(host.querySelectorAll('app-data-table'));
    expect(tables.length).toBe(1);
    // `tableLabel` is applied as aria-label on the inner <table> element.
    expect(tables[0]?.querySelector('table')?.getAttribute('aria-label')).toBe(
      'orders.detail.tabs.items',
    );
    // The overview embeds a compact timeline (no testid); the timeline TAB's
    // instance carries data-testid="order-status-timeline" and must stay
    // unstamped on first paint — like the payments tab, whose second table
    // is already excluded by the tables.length assertion above.
    expect(host.querySelector('[data-testid="order-status-timeline"]')).toBeNull();
  });

  // The overview's facts card identifies the order, its umbrella invoice and
  // the buyer — by name only (the vendor payload carries no email/phone).
  it('renders the order summary facts card on the overview', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.textContent).toContain('ORD-7');
    expect(host.textContent).toContain('Buyer One');
  });

  // The vendor's headline is their own share, summed server-side over their
  // lines — not the buyer's grand total. Absent (`whenLoaded`) means a dash.
  it('leads the summary strip with the vendor share when it was computed', async () => {
    api.show.mockReturnValue(
      of(
        order({
          vendor_total: '115.00',
          currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
        }),
      ),
    );

    const fixture = await build();
    const strip = fixture.nativeElement.querySelector('app-summary-strip');

    expect(strip).not.toBeNull();
    expect(strip?.textContent).toContain('115.00');
    expect(fixture.nativeElement.textContent).toContain('EGP');
  });

  // The totals card builds up to the grand total and the tender card shows how
  // the customer settled it; both render verbatim DECIMAL strings.
  it('renders the totals build-up and the tender breakdown', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelectorAll('app-order-money-details app-money-summary').length).toBe(2);
    expect(host.textContent).toContain('250.00');
  });

  it('shows headline facts and lifecycle dates once in the overview', async () => {
    const fixture = await build();
    const labels = Array.from(fixture.nativeElement.querySelectorAll('dt') as NodeListOf<HTMLElement>)
      .map((element) => element.textContent?.trim());
    for (const key of ['orders.totals.vendorTotal', 'orders.detail.units',
      'orders.detail.refundedTotal', 'orders.columns.createdAt', 'orders.columns.updatedAt']) {
      expect(labels.filter((label) => label === key)).toHaveLength(1);
    }
  });

  // The lifecycle action acts on the whole record and must stay reachable from
  // the header — parking it in a lazily stamped tab hides it behind a click.
  it('offers the status change from the header, not from a tab body', async () => {
    api.show.mockReturnValue(of(order({ status: OrderStatus.CONFIRMED, can_cancel: false })));
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const action = host.querySelector('[data-testid="order-status-action"]');

    expect(action).not.toBeNull();
    expect(
      host.querySelector('app-detail-header [data-testid="order-status-action"]'),
    ).not.toBeNull();
    // The form moved into the dialog; nothing is left on the page.
    expect(host.querySelector('[data-testid="order-status-target"]')).toBeNull();
  });

  // Only the legal, vendor-permitted moves are offered, and they are handed to
  // the dialog rather than re-derived there.
  it('opens the status dialog with the legal transitions for the current status', async () => {
    api.show.mockReturnValue(of(order({ status: OrderStatus.CONFIRMED, can_cancel: false })));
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
    // Physical outcomes use the evidence workflow; cancellation honors server capability.
    expect(config.data.transitions).toEqual([OrderStatus.PROCESSING]);
  });

  // A confirmed move is applied straight away and the record is re-read, so
  // the page shows the status the server actually settled on.
  it('applies the confirmed move and reloads the order', async () => {
    api.show.mockReturnValue(of(order({ status: OrderStatus.CONFIRMED, can_cancel: false })));
    const fixture = await build();
    api.updateStatus.mockReturnValue(of(undefined));
    const dialog = TestBed.inject(MatDialog);
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of({ status: OrderStatus.PROCESSING, comment: 'Preparing confirmed parcels' }),
    } as never);

    fixture.componentInstance.openStatusDialog();

    expect(api.updateStatus).toHaveBeenCalledWith(
      7,
      { status: OrderStatus.PROCESSING, comment: 'Preparing confirmed parcels' },
      expect.anything(),
    );
    expect(api.show).toHaveBeenCalledTimes(2);
  });

  it('does not offer generic physical outcomes or mark processing as terminal', async () => {
    const fixture = await build();
    expect(fixture.componentInstance.availableTransitions()).toEqual([]);
    expect(fixture.componentInstance.isTerminal()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="order-status-action"]')).toBeNull();
  });

  it('exposes only the tabs the show payload can fill', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'items',
      'addresses',
      'timeline',
      'payments',
    ]);
  });

  it('renders the timeline tab through the shared status timeline', async () => {
    const fixture = await build('timeline');
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-status-timeline')).not.toBeNull();
    expect(host.textContent).toContain('orders.detail.timeline.empty');
  });

  // The payments tab renders the embedded money trail — provider/amount/
  // status/refund figures, with no gateway transaction identifier column
  // (redacted server-side).
  it('renders embedded payments through app-data-table with no transaction column', async () => {
    api.show.mockReturnValue(
      of(
        order({
          payments: [
            {
              id: 3,
              order_id: 7,
              invoice_id: null,
              provider: 'cod',
              amount: '250.00',
              currency_id: 1,
              status: 'paid',
              refunded_amount: '0.00',
              paid_at: '2026-01-03T00:00:00+00:00',
              refunded_at: null,
              created_at: '2026-01-02T00:00:00+00:00',
            },
          ],
        }),
      ),
    );

    const fixture = await build('payments');
    const host: HTMLElement = fixture.nativeElement;
    const headers = Array.from(host.querySelectorAll('app-data-table th')).map(
      (cell) => cell.textContent?.trim() ?? '',
    );

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.textContent).toContain('payments.provider.cod');
    expect(headers.join(' ')).not.toContain('payments.columns.transaction');
  });
});
