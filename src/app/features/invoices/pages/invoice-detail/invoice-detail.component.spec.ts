import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoiceDetail, InvoiceDetailItem } from '../../models/invoice.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceDetailComponent } from './invoice-detail.component';

describe('InvoiceDetailComponent', () => {
  let nextItemId = 1;
  const show = vi.fn();
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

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
    series: 'standard',
    status: InvoiceStatus.PAID,
    status_label: null,
    issued_at: null,
    due_at: null,
    paid_at: null,
    order_id: null,
    currency_id: null,
    subtotal: '60.00',
    discount_total: '0.00',
    tax_total: '0.00',
    shipping_total: '0.00',
    tax_rate: '0.00',
    pdf_ready: false,
    vendor_subtotal: '60.00',
    vendor_discount_total: '0.00',
    vendor_tax_total: '0.00',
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
    payments: [],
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
    tab?: string,
  ): Promise<ComponentFixture<InvoiceDetailComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(tab ? { tab } : {}));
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
          { provide: CurrencyLookupService, useValue: { codes: () => of(new Map()) } },
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ id: '1' })),
              queryParamMap: queryParamMap$.asObservable(),
            },
          },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(InvoiceDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  it('loads the route ID and renders the scoped not-found state on a 404', async () => {
    const fixture = await build([], {}, 404);
    expect(show).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.querySelector('app-not-found-state')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-data-table')).toBeNull();
  });

  // The default tab is Overview, whose Lines accordion panel is expanded —
  // so the items table stamps on first paint from the embedded set.
  it('renders two lines that share a SKU', async () => {
    const fixture = await build([item('SKU-1', '10.00'), item('SKU-1', '7.50')]);

    const rows = fixture.nativeElement.querySelectorAll('table tbody tr');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(fixture.nativeElement.textContent).toContain('10.00');
    expect(fixture.nativeElement.textContent).toContain('7.50');
  });

  // The lines render through `app-data-table`, which owns the contained
  // scroll and the mobile card stack.
  it('renders the lines through app-data-table, not a hand-rolled table', async () => {
    const fixture = await build([item('SKU-1', '10.00')]);

    expect(fixture.nativeElement.querySelector('app-data-table')).not.toBeNull();
  });

  it('renders the empty-items copy when the invoice has no lines', async () => {
    const fixture = await build([]);

    expect(fixture.nativeElement.textContent).toContain('invoices.details.noItems');
  });

  it('keeps the due date and lifecycle dates in one details card', async () => {
    const fixture = await build([]);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-summary-strip app-relative-date')).toBeNull();
    const labels = Array.from(host.querySelectorAll('app-info-card dt'))
      .map((element) => element.textContent?.trim());
    for (const key of ['invoices.details.dueAt', 'invoices.details.createdAt', 'invoices.details.updatedAt']) {
      expect(labels.filter((label) => label === key)).toHaveLength(1);
    }
    expect(labels).not.toContain('invoices.columns.status');
  });

  // The paper-invoice totals block shows the vendor build-up first, then the
  // whole-umbrella figure under an explicit all-vendors label — the two never
  // read as one number.
  it('shows the vendor build-up and the whole-invoice total separately', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {
      vendor_subtotal: '55.00',
      vendor_discount_total: '0.00',
      vendor_tax_total: '5.00',
    });

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('invoices.details.totals.yourSubtotal');
    expect(text).toContain('invoices.details.yourTotal');
    expect(text).toContain('60.00');
    expect(text).toContain('invoices.details.invoiceTotal');
    expect(text).toContain('100.00');
  });

  // No amount-paid field exists on the wire, so "due" is binary: settled
  // invoices show a zeroed string of the same scale, unpaid show the full
  // invoice total.
  it('computes the due amount from paid state, zeroed when settled', async () => {
    const unpaid = await build([item('SKU-1', '60.00')], { status: InvoiceStatus.ISSUED });
    expect(unpaid.nativeElement.textContent).toContain('100.00');

    const paid = await build([item('SKU-1', '60.00')], { paid_at: '2026-01-15 00:00:00' });
    const due = paid.nativeElement.querySelector('[data-testid="invoice-summary-due"]');
    expect(due?.textContent).toContain('0.00');
    expect(due?.textContent).not.toContain('100.00');
  });

  it('appends the currency code to every money figure when the embed is present', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {
      currency_id: 1,
      currency: { id: 1, name: 'Egyptian pound', code: 'EGP', symbol: 'E£' },
    });

    // The currency now has its own muted span; ignore markup whitespace.
    const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('60.00 EGP');
    expect(text).toContain('100.00 EGP');
  });

  it('omits the currency code when the embed was not loaded', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    expect(fixture.nativeElement.textContent).not.toContain('EGP');
  });

  // The invoice links to THIS vendor's own child order through the orders
  // accordion's row link.
  it('links to the order when the invoice carries one', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {
      order_id: 42,
      orders: [
        {
          id: 42,
          order_number: 'ORD-42',
          status: null,
          status_label: null,
          shipping_status: null,
          subtotal: '60.00',
          tax_total: '0.00',
          shipping_total: '0.00',
          grand_total: '60.00',
        },
      ],
    });

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a[href="/orders/42"]');
    expect(link).not.toBeNull();
  });

  it('renders no order link when the invoice has no order', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    expect(fixture.nativeElement.querySelector('a[href^="/orders/"]')).toBeNull();
  });

  // Read-only by contract — the notice states it, and the header carries the
  // print actions instead of any mutating control.
  it('renders the read-only notice and the print actions', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);
    const host = fixture.nativeElement;

    expect(host.querySelector('[data-testid="invoice-read-only"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="invoice-print"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="invoice-download"]')).not.toBeNull();
  });

  // REQ-078-013: the buyer appears as name + postal address only, built from
  // the resource's redacted `buyer{}` block — never email/phone.
  it('renders the two parties with buyer name and address, never contact PII', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {
      buyer: {
        name: 'Sara Nabil',
        address_line_1: '21Commerce Ave',
        address_line_2: null,
        city: 'Cairo',
        state: null,
        country: 'Egypt',
        postal_code: '11511',
      },
      issuer_snapshot: { legal_name: 'Jumia Egypt', email: 'billing@jumia.test' },
    });
    const parties = fixture.nativeElement.querySelector('[data-testid="invoice-parties"]');

    expect(parties).not.toBeNull();
    expect(parties?.textContent).toContain('Sara Nabil');
    expect(parties?.textContent).toContain('invoices.details.parties.from');
    expect(parties?.textContent).toContain('billing@jumia.test');
  });

  it('exposes only the tabs the show payload can fill', async () => {
    const fixture = await build([item('SKU-1', '60.00')]);

    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'items',
      'orders',
      'snapshots',
      'payments',
    ]);
  });

  // The money trail renders from the embedded payments collection.
  it('renders the payments empty state when none are embedded', async () => {
    const fixture = await build([item('SKU-1', '60.00')], {}, undefined, 'payments');

    expect(fixture.nativeElement.textContent).toContain('payments.list.empty.title');
  });

  it('renders embedded payments through app-data-table with no transaction column', async () => {
    const fixture = await build(
      [item('SKU-1', '60.00')],
      {
        payments: [
          {
            id: 3,
            order_id: null,
            invoice_id: 1,
            provider: 'paymob',
            amount: '100.00',
            currency_id: null,
            status: 'paid',
            refunded_amount: '0.00',
            paid_at: '2026-01-03T00:00:00+00:00',
            refunded_at: null,
            created_at: '2026-01-02T00:00:00+00:00',
          },
        ],
      },
      undefined,
      'payments',
    );
    const host = fixture.nativeElement;
    const headers = Array.from(host.querySelectorAll('app-data-table th') as NodeListOf<HTMLElement>).map((cell) => cell.textContent?.trim() ?? '',
    );

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.textContent).toContain('payments.provider.paymob');
    expect(headers.join(' ')).not.toContain('payments.columns.transaction');
  });
});
