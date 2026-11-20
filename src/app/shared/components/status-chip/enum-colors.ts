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

/** The eight categorical inks are theme tokens; labels never determine color. */
export const ENUM_PALETTE = [
  'blue',
  'teal',
  'violet',
  'clay',
  'grey',
  'green',
  'rose',
  'amber',
] as const;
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

const SEMANTIC_COLORS: Readonly<Record<string, EnumColor>> = {
  SUCCESS: 'green',
  SUCCEEDED: 'green',
  PAID: 'green',
  ACTIVE: 'green',
  ENABLED: 'green',
  DELIVERED: 'green',
  APPROVED: 'green',
  ACCEPTED: 'green',
  VERIFIED: 'green',
  ANSWERED: 'green',
  READY: 'green',
  SENT: 'green',
  AVAILABLE: 'green',
  SETTLED: 'green',
  FAILED: 'rose',
  CANCELLED: 'rose',
  REJECTED: 'rose',
  DISPUTED: 'rose',
  REVOKED: 'rose',
  REVERSED: 'rose',
  RETURNED: 'rose',
  LOW: 'rose',
  PENDING: 'amber',
  AWAITING: 'amber',
  AWAITING_CONFIRMATION: 'amber',
  PENDING_APPROVAL: 'amber',
  MANUAL_PENDING: 'amber',
  PAYOUT_PENDING: 'amber',
  UNDER_REVIEW: 'amber',
  DRAFT: 'grey',
  DISABLED: 'grey',
  INACTIVE: 'grey',
  HIDDEN: 'grey',
  UNVERIFIED: 'grey',
  READ: 'grey',
  EXPIRED: 'grey',
};

function mapEnum(
  definition: Readonly<Record<string, string | number>>,
): Readonly<Record<string, EnumColor>> {
  const entries = Object.entries(definition);
  const used = new Set<EnumColor>();
  const colors: Record<string, EnumColor> = {};
  // Reserve the first semantic match before assigning other values. When an
  // enum has two pending/negative/inactive states, the later one gets an unused
  // categorical ink so the values remain distinguishable within that enum.
  for (const [key, value] of entries) {
    const semantic = SEMANTIC_COLORS[key];
    if (semantic && !used.has(semantic)) {
      colors[String(value)] = semantic;
      used.add(semantic);
    }
  }
  for (const [key, value] of entries) {
    if (colors[String(value)]) continue;
    const color = ENUM_PALETTE.find((candidate) => !used.has(candidate));
    // The palette holds eight inks for values that carry no semantic color;
    // an enum with more states than that (ReturnStatus has nine) used to
    // THROW at module load, taking every page that renders a chip down with
    // it. Overflow values degrade to the neutral grey instead.
    colors[String(value)] = color ?? 'grey';
    used.add(color ?? 'grey');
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
  return ENUM_COLORS[name][String(normalized)] ?? 'grey';
}

/** Compatibility for non-enum metadata; actual enums always use enumColor. */
export const VARIANT_COLORS = {
  success: 'green',
  danger: 'rose',
  warning: 'amber',
  neutral: 'grey',
  muted: 'grey',
  info: 'blue',
  progress: 'teal',
  caution: 'clay',
} as const satisfies Record<string, EnumColor>;
