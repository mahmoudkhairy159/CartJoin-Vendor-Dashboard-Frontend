import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import { FilterSpec, ListQuery, intEnumQueryValue } from '@shared/utils/list-query';

/**
 * `ShipmentController::index` (vendor) — status is the only meaningful filter
 * exposed; `order_id` scoping happens server-side through the vendor's own
 * order-item ownership, never through a client-supplied filter.
 */
export interface ShipmentFilters {
  status: ShipmentStatus;
}

export const SHIPMENT_FILTER_SPEC: FilterSpec<ShipmentFilters> = {
  status: intEnumQueryValue(ShipmentStatusValues),
};

export type ShipmentPageQuery = ListQuery<ShipmentFilters>;
