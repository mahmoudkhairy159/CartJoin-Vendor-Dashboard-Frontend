import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';

import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout, VendorPayoutBalance } from '../../models/payout.model';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutDetailComponent } from './payout-detail.component';

/**
 * The settlement fact/subtitle used to render the raw `#1`: the payout
 * resource carried only `settlement_id`, so there was nothing readable to
 * show. The resource now embeds `settlement {id, settlement_number}` and this
 * page labels the link (and the header subtitle) with the number.
 */
describe('PayoutDetailComponent', () => {
  const api = { show: vi.fn(), balance: vi.fn() };

  const payout = (overrides: Partial<Payout> = {}): Payout =>
    ({
      id: 4,
      vendor_id: 1,
      settlement_id: 1,
      settlement: { id: 1, settlement_number: 'SETTLE-SHOWCASE-001-001' },
      payout_number: 'PAY-4',
      currency_id: 1,
      currency: { id: 1, name: 'Egyptian Pound', code: 'EGP', symbol: 'E£' },
      destination_snapshot: { provider: 'stripe', holder: '****', reference: 'masked' },
      amount: '154.97',
      provider: 'stripe',
      transfer_reference: 'tr_1',
      status: PayoutStatus.PAID,
      status_label: 'Paid',
      transferred_at: '2026-01-02T00:00:00+00:00',
      paid_at: '2026-01-03T00:00:00+00:00',
      ...overrides,
    }) as unknown as Payout;

  const build = async (): Promise<ComponentFixture<PayoutDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PayoutDetailComponent],
        providers: [
          provideRouter([{ path: 'payouts/:id', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: PayoutsApiService, useValue: api },
          {
            provide: ActivatedRoute,
            useValue: { paramMap: of(convertToParamMap({ id: '4' })) },
          },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(PayoutDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.balance.mockReset();
    api.balance.mockReturnValue(of(undefined));
    api.show.mockReset();
    api.show.mockReturnValue(of(payout()));
  });

  it('keeps the balance rows in place while balances load', async () => {
    const balance = new Subject<VendorPayoutBalance>();
    api.balance.mockReturnValue(balance);
    const fixture = await build();
    const rows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll(
      '.payout-detail__balances dd',
    );
    expect(rows).toHaveLength(4);
    expect(rows.item(0).textContent).not.toContain('25.00');

    balance.next({
      currency_id: 1,
      payable: '25.00',
      receivable: '0.00',
      pending_payouts: '25.00',
      held_payouts: '0.00',
      paid_payouts: '0.00',
      available_to_payout: '0.00',
    });
    balance.complete();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.payout-detail__balances dd')).toBe(rows.item(0));
    expect(rows.item(0).textContent).toContain('25.00');
  });

  it('labels the settlement fact with the settlement number', async () => {
    const fixture = await build();

    const fact = [...fixture.nativeElement.querySelectorAll('.entity-detail__fact')].find((f) =>
      f.textContent.includes('SETTLE-SHOWCASE-001-001'),
    );
    expect(fact).not.toBeUndefined();
    expect(fact?.textContent).not.toContain('#1');
    expect(fixture.componentInstance.settlementLabel()).toBe('SETTLE-SHOWCASE-001-001');
  });

  it('links the settlement fact to the settlement page', async () => {
    const fixture = await build();

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector(
      'a[href="/settlements/1"]',
    );
    expect(link).not.toBeNull();
  });

  // The embed is `whenLoaded` — absent must degrade to the bare #id rather
  // than rendering "undefined".
  it('falls back to the bare #id when the settlement embed is absent', async () => {
    api.show.mockReturnValue(of(payout({ settlement: null })));
    const fixture = await build();

    expect(fixture.componentInstance.settlementLabel()).toBe('#1');
    expect(fixture.componentInstance.settlementSubtitle()).toBe(
      'settlements.payouts.detail.settlementSubtitle',
    );
    expect(fixture.nativeElement.textContent).not.toContain('SETTLE-SHOWCASE');
  });
});
