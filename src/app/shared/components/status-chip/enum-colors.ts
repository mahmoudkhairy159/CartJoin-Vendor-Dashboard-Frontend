import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { OrderStatus } from '@domain/enums/order-status';
import { OrderPaymentStatus } from '@domain/enums/order-payment-status';
import { ShippingStatus } from '@domain/enums/shipping-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { PayoutStatus } from '@domain/enums/payout-status';
import { ReviewStatus } from '@domain/enums/review-status';
import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { ReturnStatus } from '@domain/enums/return-status';
import { RefundStatus } from '@domain/enums/refund-status';
import { CommissionStatus } from '@domain/enums/commission-status';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';

/**
 * Status chips speak five semantic tones (Noir & Ivory §2): one meaning per
 * tone, never a rotating hue. Anything not named below renders neutral.
 */
export const ENUM_PALETTE = ['success', 'warning', 'danger', 'info', 'neutral'] as const;
export type EnumColor = (typeof ENUM_PALETTE)[number];

/** Register each enum rendered as a chip once, including non-generated API unions. */
export const ENUM_DEFINITIONS = {
  ProductStatus,
  ProductType,
  OrderStatus,
  OrderPaymentStatus,
  ShippingStatus,
  PaymentPaymentStatus,
  InvoiceStatus,
  ShipmentStatus,
  SettlementStatus,
  PayoutStatus,
  ReviewStatus,
  ProductQuestionStatus,
  ReturnStatus,
  RefundStatus,
  CommissionStatus,
  CommissionAdjustmentType,
  VendorDocumentType,
  VendorDocumentStatus,
  VendorRolePermissionType,
  TenantVendorStatus,
  Readiness: { PENDING: 0, READY: 1 },
  Boolean: { DISABLED: 0, ENABLED: 1 },
  Verification: { UNVERIFIED: 0, VERIFIED: 1 },
  Response: { AWAITING: 0, ANSWERED: 1 },
  ReadState: { UNREAD: 0, READ: 1 },
  LowStock: { AVAILABLE: 0, LOW: 1 },
  InviteStatus: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REVOKED: 'revoked',
    EXPIRED: 'expired',
  },
  NotificationStatus: { PENDING: 'pending', SENT: 'sent', FAILED: 'failed' },
} as const;
export type EnumName = keyof typeof ENUM_DEFINITIONS;

const TONE_KEYWORDS: ReadonlyArray<readonly [RegExp, EnumColor]> = [
  // Whole `_`-delimited words only (so INACTIVE is not ACTIVE and ALLOWED is
  // not LOW). Order matters: the first match wins.
  [/^PARTIALLY_|^(REFUND|RETURN)_REQUESTED$/, 'warning'],
  [/(^|_)(FAILED|CANCELLED|CANCELED|REJECTED|DISPUTED|REVOKED|REVERSED|DECLINED|LOW|OUT_OF_STOCK|SUSPENDED|BLOCKED|LOST|DAMAGED|CHARGEBACK)(_|$)/, 'danger'],
  [/(^|_)(PENDING|AWAITING|UNDER_REVIEW|IN_REVIEW|REQUESTED|ON_HOLD|UNPAID|DUE|OVERDUE)(_|$)/, 'warning'],
  [/(^|_)(SHIPPED|IN_TRANSIT|OUT_FOR_DELIVERY|PROCESSING|CONFIRMED|PACKED|READY_TO_SHIP|PICKED|SCHEDULED|SUBMITTED|ISSUED|PARTIAL)(_|$)/, 'info'],
  [/(^|_)(SUCCESS|SUCCEEDED|PAID|ACTIVE|ENABLED|DELIVERED|APPROVED|ACCEPTED|VERIFIED|ANSWERED|READY|SENT|AVAILABLE|SETTLED|PUBLISHED|COMPLETED|RESOLVED|REFUNDED)(_|$)/, 'success'],
];

function toneFor(key: string): EnumColor {
  for (const [pattern, tone] of TONE_KEYWORDS) {
    if (pattern.test(key)) return tone;
  }
  return 'neutral';
}

function mapEnum(
  definition: Readonly<Record<string, string | number>>,
): Readonly<Record<string, EnumColor>> {
  const colors: Record<string, EnumColor> = {};
  for (const [key, value] of Object.entries(definition)) {
    colors[String(value)] = toneFor(key);
  }
  return Object.freeze(colors);
}

export const ENUM_COLORS = Object.fromEntries(
  Object.entries(ENUM_DEFINITIONS).map(([name, definition]) => [name, mapEnum(definition)]),
) as Readonly<Record<EnumName, Readonly<Record<string, EnumColor>>>>;

export function enumColor(name: EnumName, value: string | number): EnumColor {
  const definition: Readonly<Record<string, string | number>> = ENUM_DEFINITIONS[name];
  // A few resource serializers expose the symbolic name instead of the backing int.
  const normalized = definition[String(value).toUpperCase()] ?? value;
  return ENUM_COLORS[name][String(normalized)] ?? 'neutral';
}

/** Non-enum variants collapse onto the same five tones. */
export const VARIANT_COLORS = {
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  neutral: 'neutral',
  muted: 'neutral',
  info: 'info',
  progress: 'info',
  caution: 'warning',
} as const satisfies Record<string, EnumColor>;
