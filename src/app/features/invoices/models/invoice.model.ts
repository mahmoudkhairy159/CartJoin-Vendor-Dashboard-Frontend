import { InvoiceStatus } from '@domain/enums/invoice-status';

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
  sku: string;
  name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  status: InvoiceStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  issued_at: string | null;
  buyer: InvoiceBuyer;
  items: InvoiceItem[];
}
