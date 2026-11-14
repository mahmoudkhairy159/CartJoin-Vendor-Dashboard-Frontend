import { EntityType } from '@shared/utils/entity-destinations';
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';

/**
 * Polymorphic actor resolution for the order surface — mirrors the admin
 * dashboard's `order-actors.ts`. `changed_by_type` arrives as a raw PHP
 * fully-qualified class name (the module's morph map covers only `order`), so
 * it must go through the shared reduction before anything renders:
 *
 * - `resolveActorEntityType` → the entity-link destination for the four actor
 *   kinds with an implemented, independently guarded detail route — on the
 *   vendor guard that is only `vendorStaff` (the vendor's own staff); admins,
 *   tenant admins and customers have no vendor-side destination and degrade to
 *   plain text.
 * - `actorLabelKey` → the `orders.actors.*` i18n key for a recognised kind, or
 *   `null` so the caller falls back to a neutral "unknown actor" string rather
 *   than echoing the namespace.
 */
export function orderActorEntityType(type: string | null | undefined): EntityType | null {
  return resolveActorEntityType(type);
}

export function orderActorLabelKey(type: string | null | undefined): string | null {
  return actorLabelKey(type, 'orders.actors');
}
