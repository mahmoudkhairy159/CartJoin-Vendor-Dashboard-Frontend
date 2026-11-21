export interface VendorPayoutAccountTenantSummary {
  id: number;
  name: string;
}

/**
 * `VendorPayoutAccountResource` (`Modules/Vendor/App/resources/Vendor/VendorPayoutAccount/VendorPayoutAccountResource.php`).
 *
 * `is_verified` is admin-only — the portal can read it (rendered as a
 * read-only `status-chip`) but `StoreVendorPayoutAccountRequest`/
 * `UpdateVendorPayoutAccountRequest` do not accept it, and the backend strips
 * it server-side even if sent. `tenant` is only present when the endpoint
 * eager-loads it (`index`/`show` both do).
 */
export interface VendorPayoutAccount {
  id: number;
  vendor_id: number;
  tenant_id: number;
  provider: string;
  external_account_reference: string;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
  tenant?: VendorPayoutAccountTenantSummary;
}

/**
 * `VendorPayoutAccountCollection` — the **list** shape, which is not
 * `VendorPayoutAccountResource`. The collection maps its rows inline and
 * replaces `external_account_reference` with
 * `external_account_reference_masked` (`App\Support\MasksSensitiveReference`:
 * four asterisks plus the last four characters, or a bare `****` for anything
 * four characters or shorter). It also drops the `tenant` object that `show`
 * can carry.
 *
 * Kept as a separate type because reading `external_account_reference` off a
 * list row silently yields `undefined` — which is exactly what the table was
 * rendering, and what the edit dialog was seeding its required reference field
 * from.
 */
export interface VendorPayoutAccountListItem {
  id: number;
  vendor_id: number;
  tenant_id: number;
  provider: string;
  external_account_reference_masked: string;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * `StoreVendorPayoutAccountRequest` / `UpdateVendorPayoutAccountRequest`
 * rules — only `provider` and `external_account_reference` are writable from
 * the portal; `vendor_id`/`tenant_id`/`is_verified` are never accepted.
 *
 * `external_account_reference` is optional here because the portal never
 * echoes the stored value back: on update the key is sent only when the
 * vendor re-entered one (`sometimes` on the request), so a provider-only fix
 * leaves the stored destination untouched.
 */
export interface VendorPayoutAccountPayload {
  provider: string;
  external_account_reference?: string;
}
