import { PermissionKey } from '@core/authorization/permission-keys';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRole } from '@domain/models/vendor-role.model';

/**
 * The translated-name/description shape `GET /vendor-roles/{id}` carries
 * alongside the base `VendorRole` fields — declared here rather than added to
 * the shared `domain/models/vendor-role.model.ts` (owned by Phase 1's session
 * hydration path, which never needs translations) to avoid widening a type
 * other code already depends on.
 */
export interface VendorRoleTranslationFields {
  name?: string;
  description?: string | null;
}

/** Keyed by locale (`en`/`ar`, …) — matches `TranslationMap`'s index shape so
 * `translationField()` can read it directly without a cast. */
export type VendorRoleTranslations = Partial<Record<string, VendorRoleTranslationFields>>;

export type VendorRoleDetail = VendorRole & {
  /** Top-level `VendorRoleResource` field — the base `VendorRole` type omits
   * it since the session-hydration path (`VendorRoleListItem`) never reads it. */
  description?: string | null;
  translations?: VendorRoleTranslations;
  admins_count?: number;
};

/**
 * `StoreVendorRoleRequest` / `UpdateVendorRoleRequest`. `permissions` is
 * required only when `permission_type === 'custom'`; omitted entirely for
 * `'all'` rather than sent as an empty array, matching the tenant dashboard's
 * `tenant-role-form` convention.
 */
export interface VendorRolePayload {
  en: { name: string; description: string | null };
  ar: { name: string; description: string | null };
  permission_type: VendorRolePermissionType;
  permissions?: PermissionKey[];
}
