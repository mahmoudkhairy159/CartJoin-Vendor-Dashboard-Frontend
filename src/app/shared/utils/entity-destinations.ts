import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Only implemented, independently guarded detail destinations.
 *
 * This map grows one entry per feature as the phases land. Each `permission` is
 * checked against the generated {@link PermissionKey} union by the `satisfies`
 * clause below, so a typo or a key the vendor guard does not own fails to
 * compile. When a feature ships its own `<feature>.permissions.ts`, replace the
 * literal here with that constant.
 *
 * Phase 1 only implements Products and Orders as independently-linkable
 * entities. Later phases (Inventory, Returns, Refunds, Shipping, Commission,
 * Settlements, Invoices, Reviews) add their own entries here as they ship.
 */
export const ENTITY_DESTINATIONS = {
  product: { path: ['/products'], permission: 'vendor.products.show' },
  order: { path: ['/orders'], permission: 'orders.show' },
  shipment: { path: ['/shipping'], permission: 'vendor.shipments.show' },
  vendorStaff: { path: ['/vendor-staff'], permission: 'vendor-staff.show' },
  vendorRole: { path: ['/vendor-roles'], permission: 'vendor-roles.show' },
  payout: { path: ['/payouts'], permission: 'payouts.show' },
  settlement: { path: ['/settlements'], permission: 'settlements.show' },
} as const satisfies Record<string, { path: readonly string[]; permission: PermissionKey }>;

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
 * an arbitrary morph string. No actor type resolves to a detail page on this
 * surface yet — a `vendor_admin` actor is real and should still render its
 * name, but has no vendor-side detail page to link to in Phase 1.
 */
export function auditEntityType(_type: string | null | undefined): EntityType | null {
  return null;
}
