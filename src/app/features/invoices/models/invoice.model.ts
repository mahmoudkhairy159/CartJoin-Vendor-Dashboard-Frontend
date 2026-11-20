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

/**
 * The vendor's own totals over their own invoice lines, computed server-side
 * (`vendor_totals` on the resource): gross subtotal → line discounts → tax →
 * shipping, landing on `grand_total` — the payable figure this vendor
 * reconciles against. Every value is a bcmath string; never a float.
 */
export interface VendorInvoiceTotals {
  subtotal: string;
  discount_total: string;
  tax_total: string;
  shipping_total: string;
  grand_total: string;
}

/**
 * `vendor_totals` resolved against the legacy rollout payload, which carried
 * the vendor build-up as flat `vendor_*` columns and no shipping split.
 * `shipping_total` is `null` in that fallback — the UI hides the row rather
 * than showing a fabricated zero.
 */
export type ResolvedVendorTotals = Omit<VendorInvoiceTotals, 'shipping_total'> & {
  shipping_total: string | null;
};

/**
 * Reads `vendor_totals`, falling back to the legacy flat `vendor_*` columns
 * while the API rolls out. Returns `null` when neither shape is present.
 */
export function vendorTotalsOf(
  invoice:
    | {
        vendor_totals?: VendorInvoiceTotals | null;
        vendor_subtotal?: string;
        vendor_discount_total?: string;
        vendor_tax_total?: string;
        vendor_line_subtotal?: string;
      }
    | null
    | undefined,
): ResolvedVendorTotals | null {
  if (invoice?.vendor_totals) {
    return invoice.vendor_totals;
  }
  if (!invoice) {
    return null;
  }
  return {
    subtotal: invoice.vendor_subtotal ?? '0.00',
    discount_total: invoice.vendor_discount_total ?? '0.00',
    tax_total: invoice.vendor_tax_total ?? '0.00',
    shipping_total: null,
    grand_total: invoice.vendor_line_subtotal ?? '0.00',
  };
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
  /**
   * `null` while the status is DRAFT — the invoice is numbered at issuance,
   * so a draft renders `#id` / the dash placeholder instead.
   */
  invoice_number: string | null;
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

  /**
   * **This vendor's own totals** over their own lines — the figures the UI
   * displays. Optional so the model tolerates the legacy rollout payload,
   * which had no `vendor_totals` block; `vendorTotalsOf()` resolves either
   * shape.
   */
  vendor_totals?: VendorInvoiceTotals | null;

  // LEGACY WHOLE-INVOICE HEADER FIGURES (all vendors' lines on the umbrella
  // invoice, admin's own column names verbatim). The hardened payload drops
  // them — a vendor has no business in other vendors' money — so they are
  // optional here and must never be displayed.
  subtotal?: string;
  discount_total?: string;
  tax_total?: string;
  shipping_total?: string;
  tax_rate?: string;
  /** Informational only — there is no vendor PDF route, so never a link. */
  pdf_ready: boolean;

  // LEGACY vendor build-up columns — superseded by `vendor_totals`, kept so
  // `vendorTotalsOf()` can fall back while the payload shapes coexist.
  vendor_subtotal?: string;
  vendor_discount_total?: string;
  vendor_coupon_discount?: string | null;
  vendor_coupon_shipping_discount?: string | null;
  vendor_tenant_coupon_funding?: string | null;
  vendor_tax_total?: string;
  /** Σ(line_total) — tax-inclusive; the legacy stand-in for `grand_total`. */
  vendor_line_subtotal?: string;
  buyer: InvoiceBuyer;
  items: InvoiceItem[];
}

/** `GET /invoices/{id}` — `Vendor/Invoice/InvoiceResource`. */
export interface InvoiceDetail extends Invoice {
  issuer_snapshot: Record<string, unknown> | null;
  /**
   * LEGACY: the umbrella invoice's money trail. The hardened payload no
   * longer carries it — payment state reads from the status chip — kept
   * optional so the model tolerates both shapes during rollout.
   */
  payments?: VendorPayment[];
  items: InvoiceDetailItem[];
  orders: InvoiceVendorOrder[];
  created_at: string | null;
  updated_at: string | null;
}
