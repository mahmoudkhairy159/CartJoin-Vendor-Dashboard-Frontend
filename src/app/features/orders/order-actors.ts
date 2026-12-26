import { actorLabelKey } from '@shared/utils/actor-label';

export function orderActorLabelKey(type: string | null | undefined): string | null {
  return actorLabelKey(type, 'orders.actors');
}
