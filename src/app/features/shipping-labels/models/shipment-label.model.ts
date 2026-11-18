/** `whenLoaded` provider summary a label resource carries. */
export interface ShipmentLabelProviderSummary {
  id: number;
  code: string;
  name: string;
}

/**
 * A shipment label, from `Modules/ShippingProvider/App/Http/Resources/ShipmentLabelResource`.
 *
 * The index response for a shipment's labels is a **plain, unpaginated
 * array** (`{data:[...], success, statusCode}` — no `pagination`/`meta` key),
 * confirmed against the backend: a paginated wrapper class exists but was
 * abandoned because it crashed on a plain Collection. Never build a paginator
 * for this list.
 */
export interface ShipmentLabelProvider extends ShipmentLabelProviderSummary {
  label_mode: 'manual' | 'carrier' | 'test';
  is_test: boolean;
}

export interface ShipmentLabel {
  is_test?: boolean;
  id: number;
  tenant_id: number;
  shipment_id: number;
  provider_id: number;
  label_url: string | null;
  tracking_number: string | null;
  provider?: ShipmentLabelProviderSummary;
  created_at: string;
  updated_at: string;
}
