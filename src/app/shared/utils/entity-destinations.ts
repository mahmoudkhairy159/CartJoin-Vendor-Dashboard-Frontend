import { PermissionKey, VendorPermissionKey } from '@core/authorization/permission-keys';

/**
 * Only implemented, independently guarded detail destinations.
 *
 * This map grows one entry per feature as the phases land. Each `permission` is
 * checked against the generated {@link PermissionKey} union by the `satisfies`
 * clause below, so a typo or a key the vendor guard does not own fails to
 * compile. When a feature ships its own `<feature>.permissions.ts`, replace the
 * literal here with that constant.
 *
 * Every entry below is backed by a route that exists in this app's route tree
 * and a key that exists on the vendor guard — both verified before the entry
 * was added. Admin-side kinds the vendor guard cannot reach (brand, category,
 * user, tenant, payment…) are deliberately absent: a vendor sees a
 * narrower slice of the marketplace, and `app-entity-link` degrades to plain
 * text rather than offering a link that would 403 or 404.
 *
 * Deliberately NOT registered:
 * - `tax` (`/taxes/:id`) and `notification` (`/notifications/inbox/:id`) — both
 *   are real routes, but neither has a permission key on this guard
 *   (`Modules/Tax` ships no `config/vendor_acl.php`; notifications are
 *   actor-scoped), and `permission` is required by the `satisfies` clause.
 */
export const ENTITY_DESTINATIONS = {
  product: { path: ['/products'], permission: 'vendor.products.show' },
  brand: { path: ['/brands'], permission: 'brands.show' },
  category: { path: ['/categories'], permission: 'categories.show' },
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
} as const satisfies Record<string, { path: readonly string[]; permission: VendorPermissionKey }>;

export type EntityType = keyof typeof ENTITY_DESTINATIONS;

export interface EntityReference {
  type: EntityType;
  id: number | null | undefined;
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
