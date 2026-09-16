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
 * `StoreVendorPayoutAccountRequest` / `UpdateVendorPayoutAccountRequest`
 * rules — only `provider` and `external_account_reference` are writable from
 * the portal; `vendor_id`/`tenant_id`/`is_verified` are never accepted.
 */
export interface VendorPayoutAccountPayload {
  provider: string;
  external_account_reference: string;
}
