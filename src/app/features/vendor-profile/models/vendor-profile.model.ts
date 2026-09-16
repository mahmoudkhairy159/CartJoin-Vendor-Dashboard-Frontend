/** One row of `vendor_translations` — arrives unconditionally on `GET /vendors/me`. */
export interface VendorTranslation {
  locale: string;
  name: string;
  description: string | null;
}

/**
 * `VendorResource` (`Modules/Vendor/App/resources/Vendor/Vendor/VendorResource.php`),
 * the vendor-portal (vendor-api guard) self-service shape of the acting
 * vendor's own organization profile — `GET /vendors/me`.
 *
 * `slug` and `email` are read-only from the portal: `UpdateVendorRequest`
 * accepts neither (identity/credential concerns), so they are never part of
 * {@link VendorProfileUpdatePayload}.
 */
export interface VendorProfile {
  id: number;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  logo_url: string | null;
  website: string | null;
  is_active: boolean;
  description: string | null;
  translations: VendorTranslation[];
  created_at: string;
  updated_at: string;
}

/**
 * `UpdateVendorRequest` rules: per-locale `name` (required) / `description`
 * (nullable), plus `phone`, `website`, and an optional `logo` file. `vendor_id`
 * is resolved from the auth context and never sent.
 *
 * `PUT /vendors/me` answers a message-only envelope (no updated resource) —
 * services/callers must re-fetch via `show()` after a successful update.
 */
export interface VendorProfileTranslationPayload {
  name: string;
  description?: string | null;
}

export interface VendorProfileUpdatePayload {
  en: VendorProfileTranslationPayload;
  ar: VendorProfileTranslationPayload;
  phone?: string | null;
  website?: string | null;
}
