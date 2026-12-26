import { inject } from '@angular/core';
import { SessionStore } from '@core/auth/session.store';
import { VendorPermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';

/**
 * Mirror the vendor detail routes. An explicit null means the authenticated
 * vendor can open the detail without a separate role grant. CategoryController
 * restricts this read to active categories in the selected workspace.
 */
export const ENTITY_DESTINATIONS = {
  product: { path: ['/products'], permission: 'vendor.products.show' },
  brand: { path: ['/brands'], permission: 'brands.show' },
  category: { path: ['/categories'], permission: null },
  order: { path: ['/orders'], permission: 'orders.show' },
  invoice: { path: ['/invoices'], permission: 'invoices.show' },
  shipment: { path: ['/shipping'], permission: 'vendor.shipments.show' },
  vendorStaff: { path: ['/vendor-staff'], permission: 'vendor-staff.show' },
  vendorRole: { path: ['/vendor-roles'], permission: 'vendor-roles.show' },
  payout: { path: ['/payouts'], permission: 'payouts.show' },
  settlement: { path: ['/settlements'], permission: 'settlements.show' },
  commission: { path: ['/commissions'], permission: 'commission.show' },
  refund: { path: ['/refunds'], permission: 'refunds.show' },
  return: { path: ['/returns'], permission: 'returns.show' },
  review: { path: ['/reviews'], permission: 'reviews.show' },
  question: { path: ['/questions'], permission: 'reviews.show' },
} as const satisfies Record<string, { path: readonly string[]; permission: VendorPermissionKey | null }>;

export type EntityType = keyof typeof ENTITY_DESTINATIONS;

export interface EntityReference {
  type: EntityType;
  id: number | null | undefined;
}

/** Apply the same access check to cell links and whole-row navigation. */
export function injectEntityCommands() {
  const session = inject(SessionStore);
  const permissions = inject(PermissionService);
  return (type: EntityType, id: EntityReference['id']) => {
    const actor = session.vendorAdmin();
    const { permission } = ENTITY_DESTINATIONS[type];
    if (!actor) return null;
    if (permission === null ? !session.isAuthenticated() : !permissions.has(actor.role, permission)) {
      return null;
    }
    return entityCommands(type, id);
  };
}

export function entityCommands(
  type: EntityType,
  id: number | null | undefined,
): (string | number)[] | null {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
    ? [...ENTITY_DESTINATIONS[type].path, id]
    : null;
}

/**
 * Maps a polymorphic actor type to a destination.
 *
 * Resources emit `Str::snake(class_basename($actor))`; never infer a route from
 * an arbitrary morph string — this is a closed allow-list, so an unrecognised
 * or spoofed morph value resolves to `null` and renders as plain text.
 *
 * A `vendor_admin` actor is the vendor's own staff member and resolves to
 * `/vendor-staff/:id`. Every other actor a vendor can observe (platform admins,
 * tenant admins, buyers) has no vendor-side detail page by design.
 */
export function auditEntityType(type: string | null | undefined): EntityType | null {
  switch (type) {
    case 'vendor_admin':
      return 'vendorStaff';
    default:
      return null;
  }
}
