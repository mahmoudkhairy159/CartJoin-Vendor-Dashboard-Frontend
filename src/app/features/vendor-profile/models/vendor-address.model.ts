/**
 * `VendorAddressType` (`Modules/Vendor/App/Enums/VendorAddressType.php`):
 * 1 = legal, 2 = warehouse, 3 = office, 4 = returns.
 */
export type VendorAddressType = 1 | 2 | 3 | 4;

/**
 * `VendorAddressResource` (`Modules/Vendor/App/resources/Vendor/VendorAddress/VendorAddressResource.php`),
 * the vendor-portal self-service shape — omits `tenant_id` (portal-created
 * addresses are not tenant-scoped from this surface).
 */
export interface VendorAddress {
  id: number;
  vendor_id: number;
  type: VendorAddressType | null;
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
  line1: string | null;
  line2: string | null;
  postal_code: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * `StoreVendorAddressRequest` / `UpdateVendorAddressRequest` rules — every
 * field nullable, `vendor_id`/`tenant_id` never accepted from the body (both
 * resolved from auth/workspace context).
 */
export interface VendorAddressPayload {
  type?: VendorAddressType | null;
  country_id?: number | null;
  state_id?: number | null;
  city_id?: number | null;
  line1?: string | null;
  line2?: string | null;
  postal_code?: string | null;
  phone?: string | null;
}
