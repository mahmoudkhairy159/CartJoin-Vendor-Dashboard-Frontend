import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { MoneyCurrency } from '@domain/models/currency.model';
import { VendorPayment } from '@domain/models/payment.model';

/**
 * A (possibly multi-vendor) order, as seen through the vendor-api surface —
 * `Modules/Order/App/Http/Resources/Vendor/Order/OrderResource`.
 *
 * **PII-redacted by construction, not by conditional omission.** The vendor
 * resource never serializes the buyer's email or phone at all — only
 * `buyer_name` and a phone-stripped `shipping_address` — so those fields do
 * not exist on this interface. Do not add them back and do not render an
 * empty placeholder for them; there is nothing to redact-and-show, there is
 * simply no field.
 *
 * **`items` is already vendor-scoped server-side.** `OrderService::listForVendor()`
 * / `findOneForVendor()` eager-load `items` constrained to
 * `order_items.vendor_id = <this vendor>`, so a multi-vendor order never
 * exposes a sibling vendor's lines here. No further filtering is needed (or
 * possible) on the frontend.
 *
 * Every total is a decimal string, exactly as stored — never `parseFloat` one
 * to add it to another.
 */

/** One line of an order, snapshotted at checkout, already scoped to this vendor. */
export interface OrderItem {
  id: number;
  order_id: number;
  variant_id: number | null;
  product_id: number | null;
  /** A snapshot. The product may since have been renamed or deleted. */
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  unit_price: string;
  unit_discount: string;
  tax_amount: string;
  quantity: number;
  line_total: string;
  image_url: string | null;
}

/**
 * The buyer's shipping address, snapshotted at checkout.
 *
 * `phone` is intentionally absent — `OrderAddressResource` (vendor) redacts it.
 * Country, state and city are plain strings, not ids: the order keeps what the
 * customer typed rather than a reference that could later move.
 */
export interface OrderShippingAddress {
  id: number;
  type: string;
  first_name: string | null;
  last_name: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
}

/**
 * One row of the status history, emitted raw (not wrapped in its own resource).
 */
export interface OrderStatusHistoryEntry {
  id: number;
  order_id?: number;
  tenant_id?: number;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  comment: string | null;
  changed_by_id: number | null;
  /** A PHP class name, not the snake-cased morph alias used elsewhere. */
  changed_by_type: string | null;
  created_at: string | null;
}

export interface Order {
  is_guest_checkout?: boolean;
  id: number;
  tenant_id: number;
  vendor_id: number;
  order_number: string;
  status: OrderStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  payment_status: OrderPaymentStatus | null;
  /** Resolved server-side from the payment status enum's `label()`. */
  payment_status_label: string | null;
  shipping_status: ShippingStatus | null;
  /** Resolved server-side from the shipping status enum's `label()`. */
  shipping_status_label: string | null;

  // Money, all decimal strings.
  subtotal: string;
  discount_total: string;
  coupon_discount: string;
  coupon_code: string | null;
  tax_total: string;
  shipping_total: string;
  /** The whole order's total, not just this vendor's line items. */
  grand_total: string;

  // Order-level tender + refund figures (plain `orders` columns). One order =
  // one vendor, so `refunded_total` is this vendor's refunds. `payable_total`
  // is the tender target; the other three break it down by tender source.
  payable_total: string;
  gift_card_total: string;
  wallet_total: string;
  external_payment_due: string;
  refunded_total: string;
  paid_at: string | null;

  // Vendor-scoped money: bcmath sums over THIS vendor's `items` only, so they
  // are the figures a vendor reconciles against. Present only when `items`
  // were loaded (`whenLoaded`), hence optional — absent, never zero.
  //
  // `vendor_total` is Σ(line_total), which is customer-paid and tax-inclusive
  // but excludes order-level shipping, coupon and loyalty, so it does not
  // reconcile to `grand_total` and must never be labelled as the order total.
  /** Σ(unit_price × quantity) — gross of line discount, exclusive of tax. */
  vendor_subtotal?: string;
  /** Σ(unit_discount × quantity) — `unit_discount` is per-unit. */
  vendor_discount_total?: string;
  /** Σ(tax_amount × quantity) — `tax_amount` is per-unit. */
  vendor_tax_total?: string;
  /** Σ(line_total) — tax-inclusive; excludes shipping/coupon/loyalty. */
  vendor_total?: string;

  currency_id: number | null;
  /** `whenLoaded` — absent when the relation was not eager-loaded. */
  currency?: MoneyCurrency | null;
  placed_at: string | null;

  /** PII-redacted: name only, never email or phone. */
  buyer_name: string | null;
  /** PII-redacted: no phone. `null` when the order has no shipping address on file. */
  shipping_address: OrderShippingAddress | null;

  /** Loaded on index and show, already restricted to this vendor's own lines. */
  items?: OrderItem[];
  /** Show only. Gateway-identifier-redacted vendor payment embed. */
  payments?: VendorPayment[];
  /** Umbrella invoice reference; the vendor invoice detail re-scopes lines to this vendor. */
  invoice_id: number | null;
  /** Show only (`whenLoaded('invoice')`). */
  invoice_number?: string | null;
  /** Show only. */
  status_history?: OrderStatusHistoryEntry[];

  created_at: string | null;
  updated_at: string | null;
}

/**
 * The vendor-visible slice of `OrderService::TRANSITION_MAP`
 * (`Modules/Order/App/Services/OrderService.php`), mirrored client-side so the
 * status-update control only ever offers a move that can succeed.
 *
 * The full backend graph is:
 *
 * ```
 * pending          → confirmed, cancelled
 * confirmed        → processing, cancelled
 * processing       → shipped, cancelled
 * shipped          → delivered
 * delivered        → refund_requested
 * refund_requested → refunded, confirmed
 * ```
 *
 * **One vendor-specific carve-out:** `OrderService::guardCancellation()`
 * additionally requires the acting actor to be a Tenant Admin or Platform
 * Admin to cancel an order that has reached `processing`
 * (`CANCEL_REQUIRES_ADMIN_STATUSES`). A Vendor Admin is neither, so — per the
 * `OrderController::updateStatus()` docblock, "Vendor may NOT cancel past
 * processing" — `cancelled` is dropped from `processing`'s allowed targets
 * below. Every other edge is identical to the full graph. If this map ever
 * disagrees with the backend the server still wins (422), and its message is
 * surfaced through the global error interceptor.
 *
 * `cancelled` and `refunded` are terminal.
 */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  // No CANCELLED here — a vendor admin cannot cancel from `processing` on.
  [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUND_REQUESTED],
  [OrderStatus.REFUND_REQUESTED]: [OrderStatus.REFUNDED, OrderStatus.CONFIRMED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REFUNDED]: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return (ORDER_TRANSITIONS[from] ?? []).includes(to);
}

/** Nothing leads out of these, so the detail page says so rather than going quiet. */
export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return (ORDER_TRANSITIONS[status] ?? []).length === 0;
}

/**
 * `PUT /orders/{id}/status`.
 *
 * `status` is the string value, not an integer. `comment` is optional and
 * lands on the history row as the reason for the change.
 */
export interface OrderStatusPayload {
  status: OrderStatus;
  comment?: string | null;
}
