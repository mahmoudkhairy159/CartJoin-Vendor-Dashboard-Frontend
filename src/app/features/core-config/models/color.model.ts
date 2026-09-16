/**
 * `Modules/Core/App/resources/Vendor/Color/ColorResource`
 * (`Modules/Core/routes/vendor-api.php`: `GET colors[/{id}]`). Platform-wide
 * reference data — not tenant-scoped. `translations` is the raw translations
 * relation as loaded by the resource (locale-keyed title overrides); shaped
 * loosely since the vendor surface passes it through untransformed.
 */
export interface Color {
  id: number;
  code: string;
  title: string;
  translations?: unknown;
}
