import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ShipmentStatus } from '@domain/enums/shipment-status';
import {
  AddShipmentEventPayload,
  CreateShipmentPayload,
  Shipment,
  UpdateShipmentTrackingPayload,
} from '../models/shipment.model';

export interface ShipmentWriteOptions {
  context?: HttpContext;
}

export interface ShipmentListQuery {
  page?: number;
  status?: ShipmentStatus;
  /**
   * Server-verified parent scope for related tabs (`ShipmentFilter::orderId()`
   * — whitelisted in the vendor controller's `only([...])`). Not surfaced in
   * the toolbar — only `RELATED_LIST_SCOPE` sets it.
   */
  orderId?: number;
}

/**
 * ⚠️ **The page size is fixed at 15 and cannot be changed.**
 *
 * `ShipmentController::index` (vendor) hardcodes `paginate(15)` — any
 * `per_page` sent along is silently ignored. Do not offer a page-size
 * selector for this list; see `pages/shipment-list` for how the shared
 * `data-table`/`paginator` are configured to hide it.
 */
export const SHIPMENT_PAGE_SIZE = 15;

/**
 * Shipments, from `Modules/Shipping/routes/vendor-api.php`.
 *
 * The vendor guard can both read and **write** here — unlike Returns/Refunds,
 * Commission and Settlements, which are read-only for a vendor. Two distinct
 * write actions exist beyond creation: `addTracking` (a pure field update,
 * no new timeline row) and `addEvent` (a new `ShipmentEvent` row that may
 * also flip the shipment's own `status`). Never merge their call sites —
 * they hit different routes for different reasons.
 */
@Injectable({ providedIn: 'root' })
export class ShippingApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'shipments';

  list(query: ShipmentListQuery = {}): Observable<Paginated<Shipment> | undefined> {
    return this.api.get<Paginated<Shipment>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        status: query.status,
        orderId: query.orderId,
      }),
    });
  }

  show(id: number): Observable<Shipment | undefined> {
    return this.api.get<Shipment>(`${this.resourcePath}/${id}`);
  }

  /**
   * The vendor's only entry point for creating a shipment — surfaced as an
   * action on the Orders detail page, never as a route inside this feature,
   * because a shipment always needs an `order_id` chosen up front.
   */
  create(
    payload: CreateShipmentPayload,
    options: ShipmentWriteOptions & { headers?: Record<string, string> } = {},
  ): Observable<Shipment | undefined> {
    return this.api.post<Shipment>(this.resourcePath, payload, options);
  }

  /** Pure field update (carrier/tracking number/URL) — creates no timeline row. */
  addTracking(
    id: number,
    payload: UpdateShipmentTrackingPayload,
    options: ShipmentWriteOptions = {},
  ): Observable<Shipment | undefined> {
    return this.api.post<Shipment>(`${this.resourcePath}/${id}/tracking`, payload, options);
  }

  /** Creates a new timeline row; a `status` in the payload also updates the shipment's own status. */
  addEvent(
    id: number,
    payload: AddShipmentEventPayload,
    options: ShipmentWriteOptions = {},
  ): Observable<Shipment | undefined> {
    return this.api.post<Shipment>(`${this.resourcePath}/${id}/events`, payload, options);
  }
}
