import { InvoiceStatus } from '@domain/enums/invoice-status';
import { MoneyCurrency } from '@domain/models/currency.model';
import { VendorPayment } from '@domain/models/payment.model';

/**
 * An invoice, as seen through the vendor-api surface —
 * `Modules/Invoice/App/Http/Resources/Vendor/Invoice/BaseInvoiceResource`.
 *
 * Vendor-redacted: no buyer email/phone, no gateway/payment internals. The
 * buyer's full postal address IS present (`address_line_1/2` +
 * `postal_code`, not merely region-level — a stale backend code comment
 * claims otherwise, the resource's actual field list wins).
 *
 * `items` is always present here (the vendor-api index eager-loads it,
 * vendor-scoped to this vendor's own lines only), unlike some sibling
 * `whenLoaded` resources on other endpoints.
 */
export interface InvoiceBuyer {
  name: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
}

export interface InvoiceItem {
  /**
   * Stable key for `@for` / table tracking. The vendor resource emits it now;
   * these rows used to be tracked positionally because it did not, and the
   * same SKU can legitimately appear twice at different prices.
   */
  id: number;
  sku: string;
  name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
}

/** `Vendor/Invoice/InvoiceResource` (detail read) widens each line with these. */
export interface InvoiceDetailItem extends InvoiceItem {
  order_item_id: number | null;
  product_id: number | null;
  line_subtotal: string;
  discount_amount: string;
  tax_amount: string;
  tax_rate: string;
}

/** This vendor's own child order on the umbrella invoice, on the detail read. */
export interface InvoiceVendorOrder {
  id: number;
  order_number: string;
  status: number | null;
  status_label: string | null;
  shipping_status: number | null;
  subtotal: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  /** String-backed enum value: `standard` | `credit_note` | `proforma`. */
  series: string | null;
  status: InvoiceStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  /**
   * 079-multi-vendor-checkout: an umbrella invoice has one child order per
   * vendor, and the backend eager-loads `orders` constrained to the calling
   * vendor — so this is always THIS vendor's order, never another's. Feeds
   * `<app-entity-link type="order">`.
   */
  order_id: number | null;
  currency_id: number | null;
  /** `whenLoaded` — absent rather than null when the relation was not loaded. */
  currency?: MoneyCurrency | null;

  // WHOLE-INVOICE HEADER FIGURES (all vendors' lines on the umbrella invoice,
  // admin's own column names verbatim). Shown only next to explicitly
  // all-vendors labels — never as the vendor's share.
  subtotal: string;
  discount_total: string;
  tax_total: string;
  shipping_total: string;
  tax_rate: string;
  /** Informational only — there is no vendor PDF route, so never a link. */
  pdf_ready: boolean;

  /**
   * **This vendor's share**: bcmath sums (scale 2) over this vendor's own
   * lines, computed server-side (the build-up: gross subtotal → line
   * discounts → tax, landing on `vendor_line_subtotal`). Never a float,
   * never another vendor's money.
   */
  vendor_subtotal: string;
  vendor_discount_total: string;
  vendor_coupon_discount?: string | null;
  vendor_coupon_shipping_discount?: string | null;
  vendor_tenant_coupon_funding?: string | null;
  vendor_tax_total: string;
  /** Σ(line_total) — tax-inclusive, the figure the vendor reconciles against. */
  vendor_line_subtotal: string;
  /**
   * **The whole invoice, every vendor on it.** Named so it can never be
   * mistaken for `vendor_line_subtotal` — on a multi-vendor checkout the two
   * legitimately differ, and showing this one as "your total" would overstate
   * what the vendor is owed.
   */
  invoice_grand_total: string;
  buyer: InvoiceBuyer;
  items: InvoiceItem[];
}

/** `GET /invoices/{id}` — `Vendor/Invoice/InvoiceResource`. */
export interface InvoiceDetail extends Invoice {
  issuer_snapshot: Record<string, unknown> | null;
  /**
   * The umbrella invoice's money trail (`payments.invoice_id`) — invoice-level
   * reference data, gateway-identifier-redacted (vendor PaymentResource).
   */
  payments?: VendorPayment[];
  items: InvoiceDetailItem[];
  orders: InvoiceVendorOrder[];
  created_at: string | null;
  updated_at: string | null;
}
