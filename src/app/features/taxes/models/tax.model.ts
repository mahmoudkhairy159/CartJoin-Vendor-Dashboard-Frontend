/**
 * A tax rate, as seen through
 * `Modules/Tax/App/resources/Vendor/Tax/TaxResource` (`Modules/Tax/routes/vendor-api.php`).
 *
 * Read-only on the vendor guard: `GET taxes` / `GET taxes/{id}`, both scoped to
 * the vendor's resolved tenant (`TaxController::resolvedTenantId()`). Neither
 * route applies a `vendorPermission:` middleware — `Modules/Tax` ships no
 * `config/vendor_acl.php` — so this feature is gated by `auth:vendor-api`
 * only, same as `/reports`'s export-status polling.
 *
 * `country_name` is present only when the tax record has a related country
 * (`whenLoaded('country')`); a country-less tax rate omits it.
 */
export interface Tax {
  id: number;
  code: string;
  name: string;
  rate: string;
  country_name?: string | null;
}
