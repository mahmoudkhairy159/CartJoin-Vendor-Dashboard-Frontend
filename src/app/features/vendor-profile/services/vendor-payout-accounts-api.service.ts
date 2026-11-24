import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import {
  VendorPayoutAccount,
  VendorPayoutAccountListItem,
} from '../models/vendor-payout-account.model';

/**
 * `Modules/Vendor/App/Http/Controllers/Vendor/VendorPayoutAccountController.php`
 * — full CRUD (`index`/`store`/`show`/`update`/`destroy`), dual-scoped by
 * `vendor_id` (JWT) and the resolved `X-Tenant-ID` workspace. `is_verified` is
 * admin-only: the backend strips it even if a payload includes it, so this
 * service only ever sends `provider`/`external_account_reference`.
 * `create`/`update` answer message-only envelopes — reload the list after a
 * successful mutation rather than reading the return value.
 *
 * **`index` and `show` return different shapes.** `VendorPayoutAccountCollection`
 * maps its rows by hand and swaps `external_account_reference` for a masked
 * `external_account_reference_masked`; only `VendorPayoutAccountResource`
 * (`show`) carries the reference in full. The third type argument encodes that
 * split, so reading the full reference off a list row is a compile error rather
 * than a silent `undefined` — which is what the table was printing and what the
 * edit dialog was seeding its required reference field from.
 */
@Injectable({ providedIn: 'root' })
export class VendorPayoutAccountsApiService extends CrudApiService<
  VendorPayoutAccount,
  number,
  VendorPayoutAccountListItem
> {
  constructor() {
    super(inject(ApiClient), 'vendor-payout-accounts');
  }
}
