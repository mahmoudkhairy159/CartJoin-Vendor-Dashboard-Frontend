/**
 * A brand, as seen through
 * `Modules/Brand/App/resources/Vendor/Brand/BrandResource` (base fields only).
 *
 * Read-only on the vendor guard: `GET brands` / `GET brands/{id}`
 * (`Modules/Brand/routes/vendor-api.php`), dual-scoped server-side —
 * `ResolveVendorTenantMiddleware` requires the workspace `X-Tenant-ID`
 * header (sent by `tenantIdentityInterceptor` on every scoped call) and
 * `BrandController::index` filters to that tenant's active brands.
 */
export interface VendorBrand {
  id: number;
  image_url: string | null;
  website_url: string | null;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}
