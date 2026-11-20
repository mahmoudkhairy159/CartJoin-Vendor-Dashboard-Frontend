import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import EN from '../../../../../../public/i18n/en.json';
import AR from '../../../../../../public/i18n/ar.json';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { map, of } from 'rxjs';

import { PayoutStatus } from '@domain/enums/payout-status';
import { SettlementLineType } from '@domain/enums/settlement-line-type';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement, SettlementLine } from '../../models/settlement.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SettlementDetailComponent } from './settlement-detail.component';

describe('SettlementDetailComponent', () => {
  const api = { show: vi.fn(), lines: vi.fn() };

  const line = (overrides: Partial<SettlementLine> = {}): SettlementLine => ({
    id: 31,
    settlement_id: 5,
    currency_id: 1,
    source_type: 'commission',
    source_id: 77,
    amount: '120.50',
    line_type: SettlementLineType.COMMISSION,
    line_type_label: 'Commission',
    description: 'Commission for ORD-1',
    effective_at: '2026-01-05T00:00:00+00:00',
    ...overrides,
  });

  const settlement = (overrides: Partial<Settlement> = {}): Settlement => ({
    id: 5,
    vendor_id: 1,
    currency_id: 1,
    settlement_number: 'STL-5',
    period_start: '2026-01-01T00:00:00+00:00',
    period_end: '2026-01-31T00:00:00+00:00',
    gross_amount: '120.50',
    commission_amount: '10.00',
    net_amount: '110.50',
    carry_forward_amount: '0.00',
    status: SettlementStatus.PAID,
    status_label: 'Paid',
    closed_at: null,
    approved_at: null,
    paid_at: null,
    lines: [line()],
    payouts: [
      {
        id: 91,
        vendor_id: 1,
        settlement_id: 5,
        payout_number: 'PO-91',
        currency_id: 1,
        destination_snapshot: null,
        amount: '110.50',
        provider: 'stripe',
        transfer_reference: null,
        status: PayoutStatus.PAID,
        status_label: 'Paid',
        transferred_at: null,
        paid_at: null,
      },
    ],
    ...overrides,
  });

  const build = async (
    locale?: 'en' | 'ar',
  ): Promise<ComponentFixture<SettlementDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [SettlementDetailComponent],
        providers: [
          provideRouter([
            { path: 'settlements', children: [] },
            { path: 'settlements/:id', children: [] },
            { path: 'commissions/:id', children: [] },
            { path: 'payouts/:id', children: [] },
          ]),
          provideNoopAnimations(),
          locale ? provideTranslateService({ lang: locale }) : provideTranslateStub(),
          { provide: SettlementsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '5' })) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(SettlementDetailComponent);
    fixture.detectChanges();
    if (locale) {
      const translation = TestBed.inject(TranslateService);
      translation.setTranslation('en', EN);
      translation.setTranslation('ar', AR);
      translation.use(locale);
      fixture.detectChanges();
    }
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.show.mockReturnValue(of(settlement()));
    api.lines.mockReset();
    api.lines.mockImplementation((_id: number, page: number, perPage: number) =>
      api.show().pipe(map((source: Settlement) => {
        const items = source.lines ?? [];
        return { items, pagination: { total: items.length, current_page: page, per_page: perPage, last_page: 1, from: items.length ? 1 : null, to: items.length || null } };
      })),
    );
  });

  it('renders the lines and payouts through app-data-table, with no raw table left', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelectorAll('app-data-table').length).toBe(2);
    expect(host.querySelector('table.settlement-detail__table')).toBeNull();
    expect(host.textContent).toContain('Commission for ORD-1');
    expect(host.textContent).toContain('PO-91');
  });

  it('loads later pages from the vendor lines endpoint', async () => {
    const fixture = await build();

    fixture.componentInstance.loadLinePage({ page: 2, per_page: 25 });

    expect(api.lines).toHaveBeenNthCalledWith(1, 5, 1, 10);
    expect(api.lines).toHaveBeenNthCalledWith(2, 5, 2, 25);
    expect(fixture.componentInstance.linePage()?.pagination.current_page).toBe(2);
  });

  it('gives both embedded tables an accessible name', async () => {
    const fixture = await build();
    const labels = [...fixture.nativeElement.querySelectorAll('app-data-table table')].map(
      (table) => (table as HTMLElement).getAttribute('aria-label'),
    );

    expect(labels).toEqual(['settlements.detail.lines', 'settlements.detail.payouts']);
  });

  // source_type/source_id are on the wire but used to render nowhere at all,
  // which made a statement line impossible to trace back to what produced it.
  it('links a commission line to its commission', async () => {
    const fixture = await build();
    const href = [...fixture.nativeElement.querySelectorAll('app-entity-link a')].map((a) =>
      (a as HTMLAnchorElement).getAttribute('href'),
    );

    expect(href).toContain('/commissions/77');
  });

  it('links a carry-forward line to the settlement that carried the balance', async () => {
    api.show.mockReturnValue(
      of(settlement({ lines: [line({ source_type: 'carry_forward', source_id: 4 })] })),
    );
    const fixture = await build();
    const href = [...fixture.nativeElement.querySelectorAll('app-entity-link a')].map((a) =>
      (a as HTMLAnchorElement).getAttribute('href'),
    );

    expect(href).toContain('/settlements/4');
  });

  // There is no adjustment detail route on this guard, so it must stay text.
  it('renders an adjustment source as plain text, never as a link', async () => {
    api.show.mockReturnValue(
      of(settlement({ lines: [line({ source_type: 'adjustment', source_id: 12 })], payouts: [] })),
    );
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.textContent).toContain('Recorded entry #12');
    expect(host.querySelector('app-entity-link a')).toBeNull();
  });

  it('links a returned credit to the original payout', async () => {
    api.show.mockReturnValue(of(settlement({ payouts: [], lines: [
      line({ source_type: 'payout_return', source_id: 12, payout_id: 91, line_type_label: 'Returned payout credit' }),
    ] })));
    const fixture = await build();
    expect(fixture.nativeElement.querySelector('a[href="/payouts/91"]')?.textContent).toContain('Returned payout credit #91');
  });

  it('keeps the payout entity link', async () => {
    const fixture = await build();
    const href = [...fixture.nativeElement.querySelectorAll('app-entity-link a')].map((a) =>
      (a as HTMLAnchorElement).getAttribute('href'),
    );

    expect(href).toContain('/payouts/91');
  });
  it('links a sale to the original commission snapshot, not an order or payment', async () => {
    api.show.mockReturnValue(
      of(settlement({ lines: [line({ source_type: 'sale', source_id: 88 })], payouts: [] })),
    );
    const fixture = await build();
    expect(
      fixture.componentInstance.sourceReference(line({ source_type: 'sale', source_id: 88 })),
    ).toEqual({ type: 'commission', id: 88 });
    expect(fixture.nativeElement.querySelector('a[href="/commissions/88"]')).not.toBeNull();
  });
  it.each(['en', 'ar'] as const)(
    'labels all %s financial source kinds without inventing refund-header links',
    async (locale) => {
      const kinds = [
        'sale',
        'refund',
        'commission_reversal',
        'manual_adjustment',
        'adjustment',
        'unexpected_private_class',
      ];
      api.show.mockReturnValue(
        of(
          settlement({
            lines: kinds.map((source_type, index) =>
              line({ id: 100 + index, source_type, source_id: 70 + index }),
            ),
            payouts: [],
          }),
        ),
      );
      const fixture = await build(locale),
        text = fixture.nativeElement.textContent as string;
      const catalog = locale === 'en' ? EN : AR;
      for (const kind of ['sale', 'refund', 'commission_reversal', 'manual_adjustment'] as const)
        expect(text).toContain(catalog.settlements.lines.sources[kind]);
      expect(text).toContain(catalog.settlements.lines.sources.adjustment);
      expect(text).toContain(catalog.settlements.lines.sources.recorded_entry);
      expect(text).not.toContain('unexpected_private_class');
      expect(text).not.toContain('settlements.lines.sources.');
      for (const source_type of [
        'refund',
        'commission_reversal',
        'manual_adjustment',
        'adjustment',
        'unknown',
      ])
        expect(
          fixture.componentInstance.sourceReference(line({ source_type, source_id: 71 })),
        ).toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/refunds/71"]')).toBeNull();
    },
  );
  it('does not invent a source destination for a missing or invalid snapshot id', async () => {
    const fixture = await build();
    expect(
      fixture.componentInstance.sourceReference(line({ source_type: 'sale', source_id: null })),
    ).toBeNull();
    expect(
      fixture.componentInstance.sourceReference(line({ source_type: 'commission', source_id: -1 })),
    ).toBeNull();
  });
});
