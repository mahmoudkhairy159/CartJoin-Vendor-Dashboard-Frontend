import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip tone maps for the ORDER DETAIL page, mirroring the admin dashboard's
 * `order-display.util.ts` so an order reads identically on both dashboards:
 * amber → cobalt → violet → sky → green along the happy path, rose for
 * cancelled, orange for the refund that still needs a decision, gray once the
 * money has gone back.
 *
 * The orders LIST keeps its own action-oriented tones (`pages/order-views.ts`)
 * — those are scoped to this redesign, not a surface-wide retheme.
 *
 * `status-chip` derives its polarity from `0 | 1`, which never matches a
 * string-backed enum, so every lifecycle chip would render neutral without an
 * explicit map.
 */
export function orderStatusVariant(status: OrderStatus | null): StatusChipVariant {
  switch (status) {
    case OrderStatus.PENDING:
      return 'warning';
    case OrderStatus.CONFIRMED:
      return 'neutral';
    case OrderStatus.PROCESSING:
      return 'progress';
    case OrderStatus.SHIPPED:
      return 'info';
    case OrderStatus.DELIVERED:
      return 'success';
    case OrderStatus.CANCELLED:
      return 'danger';
    case OrderStatus.REFUND_REQUESTED:
      return 'caution';
    case OrderStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function orderPaymentStatusVariant(status: OrderPaymentStatus | null): StatusChipVariant {
  switch (status) {
    case OrderPaymentStatus.PENDING:
      return 'warning';
    case OrderPaymentStatus.AWAITING_CONFIRMATION:
      return 'info';
    case OrderPaymentStatus.PENDING_APPROVAL:
      return 'progress';
    case OrderPaymentStatus.PAID:
      return 'success';
    case OrderPaymentStatus.FAILED:
      return 'danger';
    case OrderPaymentStatus.PARTIAL_REFUND:
      return 'caution';
    case OrderPaymentStatus.REFUNDED:
      return 'muted';
    default:
      return 'neutral';
  }
}

export function orderShippingStatusVariant(status: ShippingStatus | null): StatusChipVariant {
  switch (status) {
    case ShippingStatus.PENDING:
      return 'warning';
    case ShippingStatus.PROCESSING:
      return 'progress';
    case ShippingStatus.SHIPPED:
      return 'info';
    case ShippingStatus.DELIVERED:
      return 'success';
    case ShippingStatus.RETURNED:
      return 'caution';
    default:
      return 'neutral';
  }
}

/**
 * Chip labels for a payment row of the order's embedded money trail
 * (`PaymentPaymentStatus` — the Payment module's own enum, not the order's
 * payment status). Built from the generated enum; real en/ar copy lives in the
 * `payments.status.*` i18n keys.
 */
export function paymentRowStatusVariant(status: string | null): StatusChipVariant {
  switch (status) {
    case 'paid':
      return 'success';
    case 'failed':
      return 'danger';
    case 'partial_refund':
      return 'caution';
    case 'refunded':
      return 'muted';
    case 'awaiting_confirmation':
      return 'info';
    case 'pending_approval':
      return 'progress';
    case 'pending':
      return 'warning';
    default:
      return 'neutral';
  }
}
