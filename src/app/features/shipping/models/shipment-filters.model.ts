import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

/**
 * `ShipmentController::index` (vendor) — `orderId` IS accepted (it is in the
 * controller's `only([...])` whitelist and `ShipmentFilter::orderId()` narrows
 * after the vendor scope merges in last, so it can only narrow). It is still
 * never surfaced as a toolbar control; only `RELATED_LIST_SCOPE` sets it, for
 * the order-detail page's shipments tab.
 */
export interface ShipmentFilters {
  status: ShipmentStatus;
  orderId?: number;
}

export const SHIPMENT_FILTER_SPEC: FilterSpec<ShipmentFilters> = {
  status: intEnumQueryValue(ShipmentStatusValues),
  orderId: positiveIntegerQueryValue,
};

export type ShipmentPageQuery = ListQuery<ShipmentFilters>;
