import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import { VendorAdminGender } from '@domain/enums/vendor-admin-gender';

/**
 * `VendorAdminProfileResource` / `VendorAdminAddressResource` field lists were
 * **not independently confirmed** during backend exploration (flagged in the
 * plan). These shapes are inferred from `StoreVendorAdminRequest`'s validation
 * rules for the nested `profile`/`address` bags, which is the closest available
 * source of truth — every field below round-trips through that request. If the
 * actual resource omits or renames one on read, the form still submits
 * correctly; only the edit-mode prefill for that one field would show blank.
 */
export interface VendorAdminProfile {
  preferred_locale: string | null;
  bio: string | null;
  preferences: string[] | null;
  additional_information: string[] | null;
  date_of_birth: string | null;
  gender: VendorAdminGender | null;
  nationality: string | null;
  national_id: string | null;
}

export type VendorAdminProfilePayload = Partial<VendorAdminProfile>;

export interface VendorAdminAddress {
  type: VendorAdminAddressType | null;
  label: string | null;
  phone: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  city_id: number | null;
  state_id: number | null;
  country_id: number | null;
  postal_code: string | null;
}

export type VendorAdminAddressPayload = Partial<VendorAdminAddress>;

/**
 * One `GET /vendor-staff` row / `GET /vendor-staff/{id}` record.
 *
 * Extends the session's own `VendorAdmin` shape (`domain/models/vendor-admin.model.ts`)
 * rather than duplicating its base fields — the staff list is the same
 * resource the logged-in vendor admin's own session record comes from, just
 * for a colleague instead of "me". `profile`/`address` here are the full
 * nested bags `whenLoaded()` on show/index, distinct from the session's own
 * narrower `VendorAdminProfileSummary`.
 */
export interface VendorAdminStaff extends Omit<VendorAdmin, 'profile'> {
  profile?: VendorAdminProfile | null;
  address?: VendorAdminAddress | null;
}

/**
 * `StoreVendorAdminRequest` — `vendor_id` is never client-supplied (resolved
 * from the authenticated vendor). `password`/`password_confirmation` required
 * on create.
 */
export interface VendorAdminStaffCreatePayload {
  role_id: number | null;
  name: string;
  email: string;
  phone?: string | null;
  password: string;
  password_confirmation: string;
  is_active?: 0 | 1 | null;
  is_owner?: 0 | 1 | null;
  profile?: VendorAdminProfilePayload;
  address?: VendorAdminAddressPayload;
}

/**
 * `UpdateVendorAdminRequest` — password (+confirmation) optional; omit both
 * entirely when the operator left the field blank so the current password is
 * left untouched.
 */
export type VendorAdminStaffUpdatePayload = Omit<
  VendorAdminStaffCreatePayload,
  'role_id' | 'password' | 'password_confirmation'
> &
  Partial<Pick<VendorAdminStaffCreatePayload, 'role_id' | 'password' | 'password_confirmation'>>;
