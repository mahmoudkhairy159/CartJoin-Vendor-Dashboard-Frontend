import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { VendorAddress } from '../models/vendor-address.model';

/**
 * `Modules/Vendor/App/Http/Controllers/Vendor/VendorAddressController.php` —
 * full CRUD (`index`/`store`/`show`/`update`/`destroy`), `vendor_id`/tenant
 * scope both resolved server-side. `create`/`update` answer message-only
 * envelopes (no `VendorAddressResource` in the response) — reload the list
 * after a successful mutation rather than reading the return value.
 */
@Injectable({ providedIn: 'root' })
export class VendorAddressesApiService extends CrudApiService<VendorAddress> {
  constructor() {
    super(inject(ApiClient), 'vendor-addresses');
  }
}
