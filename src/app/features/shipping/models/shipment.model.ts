import { ShipmentStatus } from '@domain/enums/shipment-status';

/**
 * One row of a shipment's timeline, from `Modules/Shipping/App/Http/Resources/ShipmentEventResource`.
 *
 * Created only through `POST /shipments/{shipment}/events` — never edited or
 * deleted once written.
 */
export interface ShipmentEvent {
  is_verified?: boolean;
  is_test?: boolean;
  id: number;
  shipment_id: number;
  tenant_id: number;
  status: ShipmentStatus;
  status_label: string;
  description: string | null;
  location: string | null;
  occurred_at: string | null;
  created_at: string;
}

/** `whenLoaded` summaries the shipment resource carries for its order/method. */
export interface ShipmentOrderSummary {
  id: number;
  order_number: string;
}

export interface ShipmentMethodSummary {
  id: number;
  name: string;
}

/**
 * A shipment, from `Modules/Shipping/App/Http/Resources/ShipmentResource` — the
 * vendor guard's write surface for fulfillment. No `vendor_id` field: ownership
 * is implicit (the backend 404s a shipment tied to an order this vendor has no
 * item in, rather than exposing the id for the reader to notice a mismatch).
 *
 * `events` and `order`/`shipping_method` are only present when the backend
 * eager-loads them (`show`, not `index`).
 */
export interface ShipmentDeliveryException {
  id: number;
  state: string;
  attempt_count: number;
  occurred_at: string;
  acknowledged_at?: string | null;
  reason_code?: string | null;
  carrier_state?: number | null;
}

export interface Shipment {
  verified_status?: ShipmentStatus | null;
  verified_status_at?: string | null;
  manual_status_options?: ShipmentStatus[];
  delivery_exception?: ShipmentDeliveryException | null;
  delivery_exception_actions?: ('report_attempt' | 'acknowledge')[];
  is_voided?: number | boolean;
  id: number;
  order_id: number;
  status: ShipmentStatus;
  status_label: string;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipping_method_id: number | null;
  shipped_at: string | null;
  delivered_at: string | null;
  order?: ShipmentOrderSummary;
  shipping_method?: ShipmentMethodSummary;
  events?: readonly ShipmentEvent[];
  created_at: string;
  updated_at: string;
}

/** `POST /shipments` body — `OrderController`'s vendor guard verifies order ownership server-side. */
export interface CreateShipmentPayload {
  order_id: number;
  shipping_method_id?: number | null;
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  status?: ShipmentStatus;
}

/**
 * `POST /shipments/{shipment}/tracking` body — a pure field update on the
 * shipment record (stamps a "dispatched" timestamp server-side). Creates no
 * timeline row. Distinct from {@link AddShipmentEventPayload} — never merge
 * the two into one form.
 */
export interface UpdateShipmentTrackingPayload {
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
}

/**
 * `POST /shipments/{shipment}/events` body — creates a new `ShipmentEvent`
 * timeline row, and if `status` is present ALSO updates the shipment's own
 * `status` as a side effect.
 */
export interface AddShipmentEventPayload {
  status?: ShipmentStatus;
  description?: string | null;
  location?: string | null;
  occurred_at?: string | null;
}
