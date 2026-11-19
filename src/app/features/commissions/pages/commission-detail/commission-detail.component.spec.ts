import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CommissionRuleType } from '@domain/enums/commission-rule-type';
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

  const build = async (
    locale?: 'en' | 'ar',
  ): Promise<ComponentFixture<CommissionDetailComponent>> => {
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
          locale ? provideTranslateService({ lang: locale }) : provideTranslateStub(),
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
    if (locale) {
      const translations = TestBed.inject(TranslateService);
      translations.setTranslation('en', EN);
      translations.setTranslation('ar', AR);
      translations.use(locale);
      fixture.detectChanges();
    }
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
    expect(fixture.componentInstance.orderSubtitle()).toBe('commissions.detail.orderSubtitleNamed');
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
    api.show.mockReturnValue(
      of(
        commission({
          net_after_adjustments: '95.00',
          fee_summary_complete: true,
          manual_vendor_adjustments: '0.00',
        }),
      ),
    );
    const fixture = await build();

    expect(fixture.componentInstance.currencyCode()).toBe('EGP');
    expect(fixture.nativeElement.textContent).toContain('EGP');
  });

  it('renders the figures without a code when the currency embed is absent', async () => {
    api.show.mockReturnValue(of(commission({ currency: null })));
    const fixture = await build();

    expect(fixture.componentInstance.currencyCode()).toBeNull();
  });

  it.each(['en', 'ar'] as const)('shows the captured rate terms in %s', async (locale) => {
    api.show.mockReturnValue(
      of(
        commission({
          rate_snapshot: {
            type: CommissionRuleType.PERCENTAGE,
            value: '12.50',
            currency_id: 1,
            fixed_amount: '3.00',
            minimum_amount: '15.00',
            effective_from: '2026-01-01T00:00:00Z',
            effective_until: '2026-02-01T00:00:00Z',
            as_of: '2026-01-02T00:00:00Z',
          },
        }),
      ),
    );
    const fixture = await build(locale);
    const card: HTMLElement = fixture.nativeElement.querySelector(
      '[data-testid="commission-rate-snapshot"]',
    );
    const copy = (locale === 'ar' ? AR : EN).commissions.detail.rateSnapshot;
    expect(card.textContent).toContain(copy.title);
    expect(card.textContent).toContain(copy.percentage);
    expect(card.textContent).toContain(copy.fixedAmount);
    expect(card.textContent).toContain(copy.minimumAmount);
    expect(card.textContent).toContain(copy.effectiveFrom);
    expect(card.textContent).toContain(copy.effectiveUntil);
    expect(card.textContent).toContain(copy.evaluatedAt);
    expect(card.textContent).toContain('12.50%');
    expect(card.textContent).toContain('3.00 EGP');
    expect(card.textContent).toContain('15.00 EGP');
    expect(card.textContent).toContain('2026');
  });

  it('formats a captured fixed fee as money and omits absent optional terms', async () => {
    api.show.mockReturnValue(
      of(
        commission({
          rate_snapshot: {
            type: CommissionRuleType.FIXED,
            value: '8.00',
            currency_id: 1,
            fixed_amount: null,
            minimum_amount: null,
            effective_from: null,
            effective_until: null,
            as_of: null,
          },
        }),
      ),
    );
    const fixture = await build('en');
    const card: HTMLElement = fixture.nativeElement.querySelector(
      '[data-testid="commission-rate-snapshot"]',
    );
    expect(card.textContent).toContain('Fixed commission');
    expect(card.textContent).toContain('8.00 EGP');
    expect(card.querySelectorAll('dt')).toHaveLength(1);
    expect(card.textContent).not.toContain('%');
  });

  it('preserves the original percentage display for a legacy commission', async () => {
    api.show.mockReturnValue(of(commission({ rate_snapshot: null })));
    const fixture = await build();
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-rate-snapshot"]'),
    ).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('10.00%');
  });

  it.each(['en', 'ar'] as const)(
    'preserves %s unknown net fee and separates positive manual vendor credit',
    async (locale) => {
      api.show.mockReturnValue(
        of(
          commission({
            net_after_adjustments: null,
            fee_summary_complete: false,
            manual_vendor_adjustments: '128.45',
          }),
        ),
      );
      const fixture = await build(locale),
        host = fixture.nativeElement as HTMLElement;
      const fee = host.querySelector('[data-testid="commission-net-fee"]')!;
      expect(fee.textContent).toContain('—');
      expect(fee.textContent).not.toContain('100.00');
      expect(fee.textContent).not.toContain('0.00');
      expect(host.querySelector('[data-testid="commission-fee-unknown"]')?.textContent).toContain(
        locale === 'en' ? 'unknown does not mean zero' : 'غير المعروف لا يعني صفرًا',
      );
      const manualBalance = host.querySelector('[data-testid="commission-manual-balance"]');
      expect(manualBalance?.textContent).toContain('128.45');
      expect(manualBalance?.textContent).toContain(
        (locale === 'ar' ? AR : EN).commissions.detail.manualBalanceHint,
      );
      expect(host.textContent).toContain(
        locale === 'en' ? 'Original recorded fee' : 'الرسوم الأصلية المسجلة',
      );
    },
  );
  it('keeps a complete zero net fee as known rather than replacing it with the original', async () => {
    api.show.mockReturnValue(
      of(
        commission({
          net_after_adjustments: '0.00',
          fee_summary_complete: true,
          manual_vendor_adjustments: '-4.00',
        }),
      ),
    );
    const fixture = await build();
    expect(fixture.componentInstance.hasNetAfterAdjustments()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-fee-unknown"]'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-net-fee"]').textContent,
    ).toContain('0.00');
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-manual-balance"]').textContent,
    ).toContain('-4.00');
  });
  it('does not trust a numeric net fee when the summary is explicitly incomplete', async () => {
    api.show.mockReturnValue(
      of(commission({ net_after_adjustments: '50.00', fee_summary_complete: false })),
    );
    const fixture = await build();
    expect(fixture.componentInstance.hasNetAfterAdjustments()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-net-fee"]').textContent,
    ).not.toContain('50.00');
  });
  it('does not invent a net or manual balance when summary fields are absent', async () => {
    const fixture = await build();
    expect(fixture.componentInstance.hasNetAfterAdjustments()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-net-fee"]').textContent,
    ).toContain('—');
    expect(
      fixture.nativeElement.querySelector('[data-testid="commission-manual-balance"]').textContent,
    ).toContain('—');
  });
});
