/**
 * `Modules/Core/App/resources/Vendor/Tag/TagResource`
 * (`Modules/Core/routes/vendor-api.php`: `GET tags` — list only, no `show`
 * route exists on this guard). Platform-wide reference data — not
 * tenant-scoped.
 */
export interface Tag {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}
