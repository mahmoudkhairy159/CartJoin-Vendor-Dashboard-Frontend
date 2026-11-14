import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CommissionStatus } from '@domain/enums/commission-status';
import { OrderItemCommission } from '../../models/commission.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionDetailComponent } from './commission-detail.component';

/**
 * R1/R2/R4 — this page used to render the commission's order as "#3", its line
 * as "#4711" and every figure without a currency code, because the vendor
 * resource carried neither the order label, the `order_items` snapshot nor the
 * currency embed.
 */
describe('CommissionDetailComponent', () => {
  const api = { show: vi.fn(), listAdjustments: vi.fn() };

  const commission = (overrides: Partial<OrderItemCommission> = {}): OrderItemCommission => ({
    id: 7,
    order_id: 3,
    order: { id: 3, order_number: 'ORD-3' },
    order_item_id: 4711,
    product_id: 501,
    product_name: 'Cedar Desk',
    variant_name: 'Walnut',
    sku: 'CD-501-W',
    vendor_id: 2,
    currency_id: 1,
    currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
    gross_amount: '1000.00',
    commission_base_amount: '1000.00',
    commission_amount: '100.00',
    commission_percentage: '10.00',
    commission_type: null,
    commission_value: '10.00',
    resolution_source: null,
    status: CommissionStatus.PENDING,
    status_label: 'Pending',
    settled_at: null,
    created_at: '2026-01-02T00:00:00+00:00',
    ...overrides,
  });

  const build = async (): Promise<ComponentFixture<CommissionDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [CommissionDetailComponent],
        providers: [
          provideRouter([
            { path: 'commissions', children: [] },
            { path: 'orders/:id', children: [] },
            { path: 'products/:id', children: [] },
          ]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: CommissionsApiService, useValue: api },
          {
            // This page mounts `<app-commission-adjustment-list />`, so the
            // stub has to satisfy three readers, not one: `paramMap` for the
            // page itself, `snapshot` for the RELATED_LIST_SCOPE factory, and
            // `queryParamMap` for the embedded list's ListPageController.
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ id: '7' })),
              queryParamMap: of(convertToParamMap({})),
              snapshot: { paramMap: convertToParamMap({ id: '7' }) },
            },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(CommissionDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.listAdjustments.mockReset();
    api.show.mockReturnValue(of(commission()));
    api.listAdjustments.mockReturnValue(of(undefined));
  });

  it('shows the order number rather than the bare order id', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.orderLabel()).toBe('ORD-3');
    expect(fixture.componentInstance.orderSubtitle()).toBe(
      'commissions.detail.orderSubtitleNamed',
    );
  });

  it('falls back to #id when the order embed is absent', async () => {
    api.show.mockReturnValue(of(commission({ order: null })));
    const fixture = await build();

    expect(fixture.componentInstance.orderLabel()).toBe('#3');
    expect(fixture.componentInstance.orderSubtitle()).toBe('commissions.detail.orderSubtitle');
  });

  it('names the product that earned the commission and shows its sku', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.productLabel()).toBe('Cedar Desk — Walnut');
    expect(fixture.componentInstance.productId()).toBe(501);
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-sku"]')?.textContent,
    ).toContain('CD-501-W');
  });

  // The snapshot is nullable — an order line that no longer resolves must fall
  // back to its id rather than rendering an empty fact.
  it('falls back to the order-line id when the product snapshot is absent', async () => {
    api.show.mockReturnValue(
      of(commission({ product_id: null, product_name: null, variant_name: null, sku: null })),
    );
    const fixture = await build();

    expect(fixture.componentInstance.productLabel()).toBe('#4711');
    expect(fixture.componentInstance.productId()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="commission-sku"]')).toBeNull();
  });

  // The order-item fact names the line's product and links to it — the line
  // has no page of its own, so "#25"-style raw ids were dead ends.
  it('renders the order item as a product link carrying the line id', async () => {
    const fixture = await build();

    const fact = fixture.nativeElement.querySelector('[data-testid="commission-order-item-id"]');
    expect(fact).not.toBeNull();
    expect(fact?.textContent).toContain('#4711');

    const productLink = fixture.nativeElement.querySelector('a[href*="/products/501"]');
    expect(productLink).not.toBeNull();
    expect(productLink?.textContent).toContain('Cedar Desk — Walnut');
  });

  // Money is a decimal string end to end; the code is appended, never parsed in.
  it('renders the figures with the embedded currency code', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.currencyCode()).toBe('EGP');
    expect(fixture.nativeElement.textContent).toContain('EGP');
  });

  it('renders the figures without a code when the currency embed is absent', async () => {
    api.show.mockReturnValue(of(commission({ currency: null })));
    const fixture = await build();

    expect(fixture.componentInstance.currencyCode()).toBeNull();
  });
});
