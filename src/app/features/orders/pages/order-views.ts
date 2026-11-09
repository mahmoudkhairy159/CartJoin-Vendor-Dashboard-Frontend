import { I18nService } from '@core/i18n/i18n.service';
import { OrderPaymentStatus, OrderPaymentStatusValues } from '@domain/enums/order-payment-status';
import { OrderStatus, OrderStatusValues } from '@domain/enums/order-status';
import { ShippingStatus, ShippingStatusValues } from '@domain/enums/shipping-status';
import { Order, OrderItem } from '@domain/models/order.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Σ(quantity) over the vendor-scoped `items`, i.e. how many units of THIS
 * vendor's goods the order carries — not how many order lines it has.
 *
 * `null` when `items` was not loaded: the field is `whenLoaded`, so absent
 * means "not sent", never zero, and a zero would understate the order.
 */
export function orderUnitCount(order: Order): number | null {
  return order.items
    ? order.items.reduce((total, item) => total + (item.quantity ?? 0), 0)
    : null;
}

/**
 * The orders list, matching the admin list's column set as far as the
 * vendor resource goes: identity → buyer → size → the three statuses → money
 * → date → actions.
 *
 * Two money columns, deliberately: `vendor_total` is Σ(line_total) over this
 * vendor's own lines and `grand_total` is what the buyer paid for the whole
 * (possibly multi-vendor) order. Showing only the latter is the single most
 * misleading thing this list could do, so both are labelled and shown side by
 * side. `vendor_total` is `whenLoaded('items')` — a dash, never a zero, when
 * the backend did not compute it.
 *
 * Every money and numeric cell is `align: 'end'` and rendered through its own
 * template so the value can be wrapped in `<bdi dir="ltr">`.
 */
export function orderColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Order>[] {
  const dash = i18n.instant('orders.emptyValue');

  return [
    {
      key: 'order_number',
      header: i18n.instant('orders.columns.number'),
      rowLink: true,
      reference: (row) => ({ type: 'order' as const, id: row.id }),
    },
    {
      key: 'buyer_name',
      header: i18n.instant('orders.columns.buyer'),
      cell: (row) => row.buyer_name ?? dash,
    },
    {
      key: 'items',
      header: i18n.instant('orders.columns.items'),
      align: 'end',
      cell: (row) => orderUnitCount(row) ?? dash,
    },
    { key: 'status', header: i18n.instant('orders.columns.status') },
    { key: 'payment_status', header: i18n.instant('orders.columns.paymentStatus') },
    { key: 'shipping_status', header: i18n.instant('orders.columns.shippingStatus') },
    { key: 'vendor_total', header: i18n.instant('orders.columns.vendorTotal'), align: 'end' },
    { key: 'grand_total', header: i18n.instant('orders.columns.grandTotal'), align: 'end' },
    {
      key: 'placed_at',
      header: i18n.instant('orders.columns.placedAt'),
      cell: (row) =>
        formatBackendUtcDateTime(row.placed_at ?? row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * The line-item columns of an order's detail page, rendered through
 * `app-data-table`'s `rows` input (a complete, embedded set — no pager).
 *
 * No `reference` is declared here. The product link lives in the `product`
 * cell template instead, because the *name* is a checkout snapshot that must
 * be projected verbatim, and because a line's own `id` is an order-item id
 * with no detail route — declaring a foreign (product) reference on the
 * column would still never make the row clickable (`rowCommands` only picks a
 * self-reference), but it would strip the snapshot comment's context from the
 * template that explains it.
 *
 * Money columns are `align: 'end'` and stay decimal STRINGS end-to-end.
 */
export function orderItemColumns(i18n: I18nService): readonly DataTableColumn<OrderItem>[] {
  return [
    { key: 'product', header: i18n.instant('orders.items.product') },
    { key: 'sku', header: i18n.instant('orders.items.sku') },
    { key: 'unit_price', header: i18n.instant('orders.items.unitPrice'), align: 'end' },
    { key: 'quantity', header: i18n.instant('orders.items.quantity'), align: 'end' },
    { key: 'line_total', header: i18n.instant('orders.items.lineTotal'), align: 'end' },
  ];
}

export function orderFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('orders.filters.status'),
      options: OrderStatusValues.map((value) => ({
        label: i18n.instant(`orders.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * Colour follows what the vendor has to do about it, not where the order sits
 * in the sequence: `delivered` is the good terminal outcome; `cancelled` and
 * `refunded` both mean "no longer selling this" rather than being failures on
 * the vendor's part, so they read as inactive rather than negative — the
 * vendor cannot even cause a `cancelled` past `processing` (see the order
 * model's transition-graph note).
 */
export function orderStatusVariant(status: OrderStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [OrderStatus.DELIVERED],
    pending: [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.SHIPPED,
      OrderStatus.REFUND_REQUESTED,
    ],
    inactive: [OrderStatus.CANCELLED, OrderStatus.REFUNDED],
  });
}

export function paymentStatusVariant(status: OrderPaymentStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [OrderPaymentStatus.PAID],
    negative: [OrderPaymentStatus.FAILED],
    pending: [OrderPaymentStatus.PENDING_APPROVAL, OrderPaymentStatus.AWAITING_CONFIRMATION],
    inactive: [OrderPaymentStatus.REFUNDED, OrderPaymentStatus.PARTIAL_REFUND],
  });
}

export function shippingStatusVariant(status: ShippingStatus | null): StatusChipVariant {
  return statusTone(status, {
    positive: [ShippingStatus.DELIVERED],
    negative: [ShippingStatus.RETURNED],
    pending: [ShippingStatus.PENDING, ShippingStatus.PROCESSING, ShippingStatus.SHIPPED],
  });
}

export function orderStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    OrderStatusValues.map((value) => [value, i18n.instant(`orders.statuses.${value}`)]),
  );
}

export function paymentStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    OrderPaymentStatusValues.map((value) => [
      value,
      i18n.instant(`orders.paymentStatuses.${value}`),
    ]),
  );
}

export function shippingStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ShippingStatusValues.map((value) => [value, i18n.instant(`orders.shippingStatuses.${value}`)]),
  );
}

/**
 * The money rows of an order summary, in the order they build up to the
 * total. Every value stays the **string the API sent** — no arithmetic, no
 * reformatting. A row is omitted when its amount is absent or zero, so an
 * order with no coupon does not show an empty coupon line.
 *
 * `grand_total` is the **whole order's** total, not just this vendor's line
 * items — the vendor resource does not expose a vendor-scoped total, only the
 * vendor-scoped `items[]` to sum visually against the shared total.
 */
/**
 * This vendor's own share of the order, summed server-side with bcmath over
 * the vendor-scoped `items` (`Vendor/Order/OrderResource`).
 *
 * Returns an empty list when the backend did not load `items` — the fields are
 * `whenLoaded`, so absent means "not computed", never zero, and inventing a
 * `0.00` here would be a lie about the vendor's earnings.
 *
 * `vendorTotal` excludes order-level shipping, coupon and loyalty because
 * those are not line-attributed, so it deliberately does NOT reconcile to the
 * order's `grand_total`. The two blocks are labelled separately on screen for
 * exactly that reason.
 */
export function vendorTotalRows(
  order: Order,
): readonly { labelKey: string; value: string; emphasis?: boolean }[] {
  if (!hasAmount(order.vendor_total)) {
    return [];
  }

  const rows: { labelKey: string; value: string; emphasis?: boolean }[] = [];

  const optional: readonly [string, string | null | undefined][] = [
    ['orders.totals.vendorSubtotal', order.vendor_subtotal],
    ['orders.totals.vendorDiscount', order.vendor_discount_total],
    ['orders.totals.vendorTax', order.vendor_tax_total],
  ];

  for (const [labelKey, value] of optional) {
    if (hasAmount(value)) {
      rows.push({ labelKey, value: value as string });
    }
  }

  rows.push({
    labelKey: 'orders.totals.vendorTotal',
    value: order.vendor_total as string,
    emphasis: true,
  });

  return rows;
}

export function orderTotalRows(
  order: Order,
): readonly { labelKey: string; value: string; emphasis?: boolean }[] {
  const rows: { labelKey: string; value: string; emphasis?: boolean }[] = [
    { labelKey: 'orders.totals.subtotal', value: order.subtotal },
  ];

  const optional: readonly [string, string | null | undefined][] = [
    ['orders.totals.discount', order.discount_total],
    ['orders.totals.couponDiscount', order.coupon_discount],
    ['orders.totals.tax', order.tax_total],
    ['orders.totals.shipping', order.shipping_total],
  ];

  for (const [labelKey, value] of optional) {
    if (hasAmount(value)) {
      rows.push({ labelKey, value: value as string });
    }
  }

  rows.push({ labelKey: 'orders.totals.grandTotal', value: order.grand_total, emphasis: true });

  return rows;
}

/** A decimal string counts as absent when it is missing, empty, or all zeros. */
function hasAmount(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value === '') {
    return false;
  }
  return /[1-9]/.test(value);
}
