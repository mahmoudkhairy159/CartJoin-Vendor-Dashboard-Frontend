/**
 * A product category, as seen through
 * `Modules/Category/App/resources/Vendor/Category/CategoryResource`
 * (base fields + `children` when loaded).
 *
 * Read-only on the vendor guard: `GET category/categories`,
 * `GET category/categories/tree` and `GET category/categories/{id}`
 * (`Modules/Category/routes/vendor-api.php`), scoped server-side to the
 * vendor's resolved tenant via `ResolveVendorTenantMiddleware`.
 */
export interface VendorCategory {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  icon_url: string | null;
  sort_order: number;
  children?: VendorCategory[];
}
