import { VendorRoleListItem } from './vendor-role.model';

/**
 * One `VendorAdminResource` row — a staff member of a vendor account.
 *
 * `role` is optional because the resource wraps it in `whenLoaded()`, and
 * what is loaded varies by endpoint (mirroring the tenant dashboard's
 * `TenantAdmin` shape):
 *
 * | Endpoint                  | `role`  |
 * |---------------------------|---------|
 * | `POST /auth/login`        | absent  |
 * | `GET /auth/get-info`      | present |
 * | `POST /auth/update-info`  | present |
 *
 * The login gap is why `AuthService` follows a successful sign-in with
 * `/auth/get-info` rather than trusting the login body.
 */
export interface VendorAdmin {
  id: number;
  vendor_id: number;
  role_id: number;
  name: string;
  email: string;
  phone?: string | null;
  is_active: boolean;
  is_owner: boolean;
  /** Avatar, consumed by the header's account menu and app-shortcuts trigger. */
  image_url: string | null;
  created_at: string;
  updated_at: string;
  role?: VendorRoleListItem;
  /** `whenLoaded('profile')`/vendor org summary — narrow by design; the org-level
   *  Vendor Profile feature reads the full record from `GET /vendors/me` instead. */
  profile?: VendorAdminProfileSummary | null;
}

export interface VendorAdminProfileSummary {
  vendor_id: number;
  name: string;
  logo_url: string | null;
}
