import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { RefundStatus } from '@domain/enums/refund-status';
import { MoneyCurrency } from '@domain/models/currency.model';
import { Refund } from '../../models/refund.model';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { RefundsApiService } from '../../services/refunds-api.service';
import { RefundDetailComponent } from './refund-detail.component';

describe('RefundDetailComponent', () => {
  const api = { show: vi.fn() };

  const egp: MoneyCurrency = { id: 1, name: 'Egyptian pound', code: 'EGP', symbol: 'E£' };

  const refund = (overrides: Partial<Refund> = {}): Refund => ({
    id: 12,
    tenant_id: 1,
    order_id: 3,
    payment_id: 4,
    order_number: 'SHOWCASE-001-001',
    payment_reference: 'TXN-REF-4',
    amount: '500.00',
    currency_id: 1,
    currency: egp,
    status: RefundStatus.SUCCEEDED,
    status_label: 'Succeeded',
    settled_at: null,
    settlement_reference: 'SETTLE-2026-0042',
    verified_non_execution_at: null,
    has_settlement_proof: true,
    vendor_amount: '120.00',
    items: [
      {
        order_item_id: 55,
        product_id: 42,
        product_name: 'Snapshot Name',
        variant_name: null,
        sku: 'SKU-55',
        quantity: 2,
        amount: '100.00',
        tax_amount: '20.00',
      },
    ],
    created_at: '2026-01-02T00:00:00+00:00',
    updated_at: '2026-01-02T00:00:00+00:00',
    ...overrides,
  });

  const build = async (): Promise<ComponentFixture<RefundDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [RefundDetailComponent],
        providers: [
          provideRouter([
            { path: 'refunds', children: [] },
            { path: 'orders/:id', children: [] },
            // The product link on each refund line resolves against this.
            { path: 'products/:id', children: [] },
          ]),
          provideNoopAnimations(),
          provideTranslateService({ lang: 'en' }),
          { provide: RefundsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '12' })) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', { refunds: { detail: { orderTotal: 'Order total {{amount}}' } } });
    const fixture = TestBed.createComponent(RefundDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.show.mockReturnValue(of(refund()));
  });

  it('renders the supplied references in mono and links the order number to its detail route', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const order = host.querySelector('.entity-detail__facts app-entity-link a');
    expect(order?.getAttribute('href')).toBe('/orders/3');
    expect(order?.querySelector('.app-order-reference')?.textContent).toContain('SHOWCASE-001-001');
    expect(host.querySelector('.entity-detail__facts')?.textContent).toContain('TXN-REF-4');
    const headerOrder = host.querySelector('app-detail-header a[href="/orders/3"]');
    expect(headerOrder?.querySelector('.app-order-reference')?.textContent).toContain(
      'SHOWCASE-001-001',
    );
    expect(host.querySelector('a[href^="/payments"]')).toBeNull();
  });

  it('uses translated ID labels when a reference is null', async () => {
    api.show.mockReturnValue(of(refund({ order_number: null, payment_reference: null })));
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const order = host.querySelector('.entity-detail__facts app-entity-link a');
    expect(order?.getAttribute('href')).toBe('/orders/3');
    expect(order?.textContent).toContain('refunds.detail.orderSubtitle');
    expect(host.querySelector('.entity-detail__facts')?.textContent).toContain(
      'refunds.detail.paymentReference',
    );
  });

  it('renders the refund lines through app-data-table, with no raw table left', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('table.refund-detail__table')).toBeNull();
    expect(host.querySelector('[data-testid="refund-item-55"]')).not.toBeNull();
  });

  // The raw table carried no aria-label at all.
  it('gives the embedded line table an accessible name', async () => {
    const fixture = await build();
    const table = fixture.nativeElement.querySelector('app-data-table table');

    expect(table?.getAttribute('aria-label')).toBe('refunds.detail.items');
  });

  // Money is a DECIMAL string end to end; nothing here parses it.
  it('renders the line amounts verbatim', async () => {
    const fixture = await build();

    expect(fixture.nativeElement.textContent).toContain('100.00');
    expect(fixture.nativeElement.textContent).toContain('20.00');
  });

  // A refund line itself is identified by order_item_id, which has no
  // vendor-side detail route — so the ROW stays inert. The product cell is a
  // different matter: it links to the product, and `rowCommands()` ignores a
  // foreign reference, so the cell link cannot make the row clickable.
  it('keeps the row inert while still linking the product cell', async () => {
    const fixture = await build();

    expect(fixture.nativeElement.querySelector('tr.app-datatable__row--clickable')).toBeNull();

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector(
      'app-data-table app-entity-link a',
    );
    expect(link?.getAttribute('href')).toContain('/products/42');
  });

  // The name is a checkout snapshot rendered verbatim — never swapped for the
  // current catalog title — with the SKU as a sub-line.
  it('renders the product snapshot and sku instead of a bare order-item id', async () => {
    const fixture = await build();
    const cell = fixture.nativeElement.querySelector('[data-testid="refund-item-55"]');

    expect(cell?.textContent).toContain('Snapshot Name');
    expect(cell?.textContent).toContain('SKU-55');
    expect(cell?.textContent).not.toContain('#55');
  });

  // Older refunds, or lines whose order item has since been removed, carry no
  // snapshot — the cell must fall back to the id it always showed rather than
  // rendering an empty column.
  it('falls back to the order-item id when no product snapshot is present', async () => {
    api.show.mockReturnValue(
      of(
        refund({
          items: [
            {
              order_item_id: 55,
              product_id: null,
              product_name: null,
              variant_name: null,
              sku: null,
              quantity: 2,
              amount: '100.00',
              tax_amount: '20.00',
            },
          ],
        }),
      ),
    );

    const fixture = await build();
    const cell = fixture.nativeElement.querySelector('[data-testid="refund-item-55"]');

    expect(cell?.textContent).toContain('#55');
    expect(fixture.nativeElement.querySelector('app-data-table app-entity-link a')).toBeNull();
  });

  // The hardened payload carries settlement booking context — reference,
  // non-execution verification stamp and a proof indicator — all read-only.
  it('renders the settlement reference, non-execution stamp and proof indicator', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const reference = host.querySelector('[data-testid="refund-settlement-reference"]');
    expect(reference?.textContent).toContain('SETTLE-2026-0042');

    expect(host.querySelector('[data-testid="refund-non-execution"]')?.textContent).toContain(
      'refunds.emptyValue',
    );

    const proof = host.querySelector('[data-testid="refund-settlement-proof"]');
    expect(proof?.textContent).toContain('refunds.detail.settlementProofOnFile');
  });

  it('renders the dash and the missing-proof label when settlement context is absent', async () => {
    api.show.mockReturnValue(
      of(refund({ settlement_reference: null, has_settlement_proof: false })),
    );
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(
      host.querySelector('[data-testid="refund-settlement-reference"]')?.textContent,
    ).toContain('refunds.emptyValue');
    expect(host.querySelector('[data-testid="refund-settlement-proof"]')?.textContent).toContain(
      'refunds.detail.settlementProofMissing',
    );
  });

  // Every money figure carries the currency code from the eager-loaded embed.
  // (The all-vendors total rides through a translate param the stub does not
  // interpolate, so it is covered by the code on the vendor figures here.)
  it('shows the currency code on the amounts and the line money', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(
      host.querySelector('app-stat-card dd, app-stat-card .stat-value, app-stat-card')?.textContent,
    ).toContain('EGP');
    expect(host.textContent).toContain('120.00 EGP');
    expect(host.textContent).toContain('100.00 EGP');
    expect(host.textContent).toContain('20.00 EGP');
  });
});
