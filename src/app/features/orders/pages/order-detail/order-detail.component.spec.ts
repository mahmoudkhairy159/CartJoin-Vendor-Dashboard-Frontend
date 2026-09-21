import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { Order } from '@domain/models/order.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { OrdersApiService } from '../../services/orders-api.service';
import { OrderDetailComponent } from './order-detail.component';

describe('OrderDetailComponent', () => {
  const api = { show: vi.fn(), updateStatus: vi.fn() };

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

  const build = async (): Promise<ComponentFixture<OrderDetailComponent>> => {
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
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })) } },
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

  // A6: the hand-rolled <table> is gone; the lines render through
  // app-data-table, which owns the contained scroll and the mobile card stack.
  it('renders the line items through app-data-table, with no raw table left', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('table.order-detail__table')).toBeNull();
    expect(host.textContent).toContain('Snapshot Name');
    expect(host.textContent).toContain('SKU-11');
  });

  // The product link must survive the migration: the NAME is a checkout
  // snapshot projected verbatim, the link only carries navigation.
  it('keeps the product entity link around the snapshotted item name', async () => {
    const fixture = await build();
    const link = fixture.nativeElement.querySelector(
      'app-data-table app-entity-link a',
    ) as HTMLAnchorElement | null;

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/products/42');
    expect(link?.textContent).toContain('Snapshot Name');
  });

  it('gives the embedded line table an accessible name', async () => {
    const fixture = await build();
    const table = fixture.nativeElement.querySelector('app-data-table table');

    expect(table?.getAttribute('aria-label')).toBe('orders.detail.items');
  });

  // The backend ships the WHOLE order's totals while `items` is vendor-scoped,
  // so the totals block sits directly under a table of this vendor's lines
  // only. Without this notice a vendor reads grand_total as their own payout.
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
    expect(
      host.querySelector('[data-testid="order-totals-scope-notice"]')?.textContent,
    ).toContain('orders.totals.wholeOrderNotice');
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

    expect(
      host.querySelector('[data-testid="order-totals-scope-notice"]')?.textContent,
    ).toContain('orders.totals.bothScopesNotice');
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

  // `<label for>` cannot name a mat-select — the id lands on a role="combobox"
  // div, which is not a labelable element.
  it('names the status select through mat-label rather than a label[for]', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('label[for="order-status-target"]')).toBeNull();
    expect(host.querySelector('mat-form-field mat-label')?.textContent).toContain(
      'orders.transitions.selectLabel',
    );
  });
});
