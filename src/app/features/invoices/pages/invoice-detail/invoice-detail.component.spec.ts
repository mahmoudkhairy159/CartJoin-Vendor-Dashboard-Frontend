import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoiceDetail, InvoiceDetailItem } from '../../models/invoice.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceDetailComponent } from './invoice-detail.component';

describe('InvoiceDetailComponent', () => {
  let nextItemId = 1;
  const show = vi.fn();

  const item = (sku: string, unitPrice: string): InvoiceDetailItem => ({
    id: nextItemId++,
    sku,
    name: `Item ${sku}`,
    quantity: 1,
    unit_price: unitPrice,
    line_total: unitPrice,
    line_subtotal: unitPrice,
    order_item_id: null,
    product_id: null,
    discount_amount: '0.00',
    tax_amount: '0.00',
    tax_rate: '0.00',
  });

  const invoice = (
    items: InvoiceDetailItem[],
    overrides: Partial<InvoiceDetail> = {},
  ): InvoiceDetail => ({
    id: 1,
    invoice_number: 'INV-1',
    status: InvoiceStatus.PAID,
    status_label: null,
    issued_at: null,
    due_at: null,
    paid_at: null,
    order_id: null,
    currency_id: null,
    vendor_line_subtotal: '60.00',
    invoice_grand_total: '100.00',
    buyer: {
      name: 'Buyer',
      address_line_1: null,
      address_line_2: null,
      city: null,
      state: null,
      country: null,
      postal_code: null,
    },
    items,
    orders: [],
    issuer_snapshot: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  });

  const build = async (
    items: InvoiceDetailItem[],
    overrides: Partial<InvoiceDetail> = {},
    errorStatus?: number,
  ): Promise<ComponentFixture<InvoiceDetailComponent>> => {
    show
      .mockReset()
      .mockReturnValue(
        errorStatus
          ? throwError(() => ({ statusCode: errorStatus, message: '' }))
          : of(invoice(items, overrides)),
      );
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [InvoiceDetailComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          provideRouter([]),
          // `app-entity-link` resolves its destination through these two.
          { provide: PermissionService, useValue: { has: () => true } },
          { provide: SessionStore, useValue: { vendorAdmin: () => ({ role: null }) } },
          { provide: InvoicesApiService, useValue: { show } },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(InvoiceDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  };

  it('loads the route ID and renders the scoped not-found state on a 404', async () => {
    const fixture = await build([], {}, 404);
    expect(show).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.querySelector('app-not-found-state')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-data-table')).toBeNull();
  });

  // The same SKU can legitimately appear on two lines at different prices.
  // Each line now carries its own `id`, which `app-data-table`'s `trackRow`
  // prefers over the row index — so this is keyed by identity, not position.
  it('renders two lines that share a SKU', async () => {
    const fixture = await build([item('SKU-1', '10.00'), item('SKU-1', '7.50')]);

    const rows = fixture.nativeElement.querySelectorAll('table tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('10.00');
    expect(rows[1].textContent).toContain('7.50');
  });

  // A6: the hand-rolled <table> is gone; the lines render through
  // `app-data-table`, which owns the contained scroll and the mobile card
  // stack. The mobile stack duplicates each row's values into a card, so the
  // assertion above is scoped to the real <table>.
  it('renders the lines through app-data-table, not a hand-rolled table', async () => {
    const fixture = await build([item('SKU-1', '10.00')]);

    expect(fixture.nativeElement.querySelector('app-data-table')).not.toBeNull();
  });

  it('renders the empty-items copy when the invoice has no lines', async () => {
    const fixture = await build([]);

    expect(fixture.nativeElement.textContent).toContain('invoices.details.noItems');
  });

  // V3: the vendor's share and the whole-invoice total are both shown, and
  // the whole-invoice figure is labelled so it cannot be read as the
  // vendor's own money.
  it('shows the vendor share and the whole-invoice total separately', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('invoices.details.yourTotal');
    expect(text).toContain('60.00');
    expect(text).toContain('invoices.details.invoiceTotal');
    expect(text).toContain('100.00');
  });

  it('appends the currency code to every money figure when the embed is present', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {
      currency_id: 1,
      currency: { id: 1, name: 'Egyptian pound', code: 'EGP', symbol: 'E£' },
    });

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('60.00 EGP');
    expect(text).toContain('100.00 EGP');
  });

  it('omits the currency code when the embed was not loaded', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    expect(fixture.nativeElement.textContent).not.toContain('EGP');
  });

  // V3: the invoice links to THIS vendor's own child order.
  it('links to the order when the invoice carries one', async () => {
    const fixture = await build([item('SKU-1', '60.00')], { order_id: 42 });

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector('app-entity-link a');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toContain('/orders/42');
  });

  it('renders no order link when the invoice has no order', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    expect(fixture.nativeElement.querySelector('a[href^="/orders/"]')).toBeNull();
  });

  it('shows the due and paid dates only when present', async () => {
    const without = await build([item('SKU-1', '60.00')]);
    expect(without.nativeElement.textContent).not.toContain('invoices.details.paidAt');

    const with_ = await build([item('SKU-2', '60.00')], {
      due_at: '2026-01-31 00:00:00',
      paid_at: '2026-01-15 00:00:00',
    });
    expect(with_.nativeElement.textContent).toContain('invoices.details.dueAt');
    expect(with_.nativeElement.textContent).toContain('invoices.details.paidAt');
  });
});
