import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { OrderStatus } from '@domain/enums/order-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/** Lifecycle tones follow meaning: attention, positive, negative, or neutral. */
export function orderStatusVariant(status: OrderStatus | null): StatusChipVariant {
  switch (status) {
    case OrderStatus.PENDING:
      return 'warning';
    case OrderStatus.CONFIRMED:
      return 'neutral';
    case OrderStatus.PROCESSING:
      return 'warning';
    case OrderStatus.SHIPPED:
      return 'neutral';
    case OrderStatus.DELIVERED:
      return 'success';
    case OrderStatus.CANCELLED:
      return 'danger';
    case OrderStatus.REFUND_REQUESTED:
      return 'warning';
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
      return 'warning';
    case OrderPaymentStatus.PENDING_APPROVAL:
      return 'warning';
    case OrderPaymentStatus.PAID:
      return 'success';
    case OrderPaymentStatus.FAILED:
      return 'danger';
    case OrderPaymentStatus.PARTIAL_REFUND:
      return 'muted';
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
      return 'warning';
    case ShippingStatus.SHIPPED:
      return 'neutral';
    case ShippingStatus.DELIVERED:
      return 'success';
    case ShippingStatus.RETURNED:
      return 'danger';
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
      return 'muted';
    case 'refunded':
      return 'muted';
    case 'expired':
      return 'muted';
    case 'awaiting_confirmation':
      return 'warning';
    case 'pending_approval':
      return 'warning';
    case 'pending':
      return 'warning';
    default:
      return 'neutral';
  }
}
