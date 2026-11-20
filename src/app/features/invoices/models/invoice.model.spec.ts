import { Invoice, VendorInvoiceTotals, vendorTotalsOf } from './invoice.model';

describe('vendorTotalsOf', () => {
  const totals = (overrides: Partial<VendorInvoiceTotals> = {}): VendorInvoiceTotals => ({
    subtotal: '55.00',
    discount_total: '3.00',
    tax_total: '5.00',
    shipping_total: '2.50',
    grand_total: '62.50',
    ...overrides,
  });

  it('reads vendor_totals verbatim when the hardened payload carries it', () => {
    const t = totals();
    expect(vendorTotalsOf({ vendor_totals: t })).toEqual(t);
  });

  // Rollout tolerance: the legacy payload had flat vendor_* columns and no
  // shipping split. The fallback maps the build-up and leaves shipping null
  // rather than fabricating a zero.
  it('falls back to the legacy vendor_* columns when vendor_totals is missing', () => {
    expect(
      vendorTotalsOf({
        vendor_subtotal: '55.00',
        vendor_discount_total: '3.00',
        vendor_tax_total: '5.00',
        vendor_line_subtotal: '60.00',
      }),
    ).toEqual({
      subtotal: '55.00',
      discount_total: '3.00',
      tax_total: '5.00',
      shipping_total: null,
      grand_total: '60.00',
    });
  });

  it('returns null for an empty record and defaults missing legacy columns to zero', () => {
    expect(vendorTotalsOf(null)).toBeNull();
    expect(vendorTotalsOf(undefined)).toBeNull();
    expect(vendorTotalsOf({})).toEqual({
      subtotal: '0.00',
      discount_total: '0.00',
      tax_total: '0.00',
      shipping_total: null,
      grand_total: '0.00',
    });
  });

  it('resolves list rows and detail records through the same path', () => {
    const row = { vendor_totals: totals() } as Invoice;
    const legacyRow = { vendor_line_subtotal: '60.00' } as Invoice;
    expect(vendorTotalsOf(row)?.grand_total).toBe('62.50');
    expect(vendorTotalsOf(legacyRow)?.grand_total).toBe('60.00');
  });
});
