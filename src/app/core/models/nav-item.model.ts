import { VendorPermissionKey } from '@core/authorization/permission-keys';

/**
 * A sidebar entry, rendered by `SidebarComponent` as Tagus accordion sections:
 * consecutive items sharing a `section` are grouped under one Tagus
 * `.sub-title` heading (MAIN / APPS / PAGES in the template), route items
 * become Tagus `sidebar-menu-link`s and parents become `mat-expansion-panel`s.
 *
 * `permission` accepts `AnyPermissionKey` (the base `PermissionKey` catalogue
 * plus the additive `ReferenceSurfacePermissionKey` block) so nav entries for
 * the Faqs/Core-config/Settings surfaces can be typed without widening
 * `permission-keys.ts` itself.
 */
export interface NavItem {
  label: string;
  icon: string;
  route?: string;
  permission?: VendorPermissionKey | readonly VendorPermissionKey[];
  children?: readonly NavItem[];
  section?: string;
}
