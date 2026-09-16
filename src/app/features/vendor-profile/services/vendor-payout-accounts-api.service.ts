import { Injectable } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { VendorPayoutAccount } from '../models/vendor-payout-account.model';

/**
 * `Modules/Vendor/App/Http/Controllers/Vendor/VendorPayoutAccountController.php`
 * — full CRUD (`index`/`store`/`show`/`update`/`destroy`), dual-scoped by
 * `vendor_id` (JWT) and the resolved `X-Tenant-ID` workspace. `is_verified` is
 * admin-only: the backend strips it even if a payload includes it, so this
 * service only ever sends `provider`/`external_account_reference`.
 * `create`/`update` answer message-only envelopes — reload the list after a
 * successful mutation rather than reading the return value.
 */
@Injectable({ providedIn: 'root' })
export class VendorPayoutAccountsApiService extends CrudApiService<VendorPayoutAccount> {
  constructor(api: ApiClient) {
    super(api, 'vendor-payout-accounts');
  }
}
