import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { RefundStatus } from '@domain/enums/refund-status';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { Refund } from '../../models/refund.model';
import { RefundsApiService } from '../../services/refunds-api.service';
import { RefundListComponent } from './refund-list.component';

describe('RefundListComponent references', () => {
  const api = { list: vi.fn() };
  const refund: Refund = {
    id: 12,
    tenant_id: 1,
    order_id: 3,
    payment_id: 4,
    order_number: 'SHOWCASE-001-001',
    payment_reference: 'TXN-REF-4',
    amount: '500.00',
    currency_id: 1,
    currency: { id: 1, name: 'Egyptian pound', code: 'EGP', symbol: 'E£' },
    status: RefundStatus.SUCCEEDED,
    status_label: 'Succeeded',
    settled_at: null,
    settlement_reference: null,
    verified_non_execution_at: null,
    has_settlement_proof: false,
    created_at: null,
    updated_at: null,
  };

  const build = async (orderNumber: string | null) => {
    api.list.mockReturnValue(
      of({
        items: [{ ...refund, order_number: orderNumber }],
        pagination: { total: 1, per_page: 20, current_page: 1, last_page: 1, from: 1, to: 1 },
      }),
    );
    await TestBed.configureTestingModule({
      imports: [RefundListComponent],
      providers: [
        provideRouter([{ path: 'orders/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        { provide: RefundsApiService, useValue: api },
        { provide: RELATED_LIST_SCOPE, useValue: { orderId: 3 } },
      ],
    }).compileComponents();
    signInAsOwner();
    const fixture = TestBed.createComponent(RefundListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the order number as a mono link in table and mobile card views', async () => {
    const host = await build(refund.order_number);
    for (const view of ['table', '.tagus-table-cards']) {
      const order = host.querySelector(`${view} a[href="/orders/3"]`);
      expect(order?.querySelector('bdi.app-order-reference')?.textContent?.trim()).toBe(
        'SHOWCASE-001-001',
      );
    }
  });

  it('keeps the translated order ID fallback linked when the number is unavailable', async () => {
    const host = await build(null);
    const order = host.querySelector('table a[href="/orders/3"]');
    expect(order?.textContent).toContain('refunds.detail.orderSubtitle');
  });

  // The eager-loaded currency embed rides on list rows too — the vendor
  // amount carries its code instead of a bare number.
  it('renders the vendor amount with its currency code when the embed is present', async () => {
    api.list.mockReturnValue(
      of({
        items: [{ ...refund, vendor_amount: '120.00' }],
        pagination: { total: 1, per_page: 20, current_page: 1, last_page: 1, from: 1, to: 1 },
      }),
    );
    await TestBed.configureTestingModule({
      imports: [RefundListComponent],
      providers: [
        provideRouter([{ path: 'orders/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        { provide: RefundsApiService, useValue: api },
        { provide: RELATED_LIST_SCOPE, useValue: { orderId: 3 } },
      ],
    }).compileComponents();
    signInAsOwner();
    const fixture = TestBed.createComponent(RefundListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('120.00 EGP');
  });
});
