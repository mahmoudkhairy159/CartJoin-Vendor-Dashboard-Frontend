import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ShipmentLabel, ShipmentLabelProvider } from '../models/shipment-label.model';

export interface ShipmentLabelWriteOptions {
  context?: HttpContext;
}

/**
 * Shipment labels, from `Modules/ShippingProvider/routes/vendor-api.php`.
 *
 * `list()` answers a **plain array**, not a `Paginated<T>` — the index
 * response has no `pagination`/`meta` key at all
 * (`{data:[...], success, statusCode}`), confirmed against the backend
 * (a paginated wrapper class exists but was abandoned because it crashed on
 * a plain Collection). `ApiClient.unwrap()` only builds a `Paginated<T>` when
 * it finds a `pagination`/`meta` block, so a plain array passes through as
 * itself here — no paginator, ever, for this one list.
 *
 * `create()` is multipart: `label` (an optional file), `provider_id`
 * (required), `tracking_number` (optional). A `403` here
 * (`VendorLabelPurchaseDisabledException`) is not a permission bug — it means
 * the chosen provider's `vendor_label_purchase_enabled` flag is off for this
 * tenant, a normal, expected, tenant-controlled policy state. The caller
 * renders dedicated copy for it rather than a generic forbidden page.
 */
@Injectable({ providedIn: 'root' })
export class ShippingLabelsApiService {
  private readonly api = inject(ApiClient);

  providers(shipmentId: number): Observable<ShipmentLabelProvider[] | undefined> {
    return this.api.get<ShipmentLabelProvider[]>(`shipments/${shipmentId}/labels/providers`);
  }

  list(shipmentId: number): Observable<readonly ShipmentLabel[] | undefined> {
    return this.api.get<readonly ShipmentLabel[]>(`shipments/${shipmentId}/labels`);
  }

  /** `formData` carries `provider_id`, optional `label` file, optional `tracking_number`. */
  create(
    shipmentId: number,
    formData: FormData,
    options: ShipmentLabelWriteOptions = {},
  ): Observable<ShipmentLabel | undefined> {
    return this.api.post<ShipmentLabel>(`shipments/${shipmentId}/labels`, formData, options);
  }
}
