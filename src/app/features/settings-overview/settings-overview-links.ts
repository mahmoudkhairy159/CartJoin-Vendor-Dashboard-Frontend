import type { VendorPermissionKey } from '@core/authorization/permission-keys';
import { CORE_CONFIG_PAGE_PERMISSIONS } from '@features/core-config/core-config.permissions';
import { WORKSPACE_TERMS_PERMISSIONS } from '@features/workspace-terms/workspace-terms.permissions';

export const SETTINGS_OVERVIEW_LINKS = [
  { path: '/store-configuration', label: 'nav.storeConfiguration', permission: CORE_CONFIG_PAGE_PERMISSIONS },
  { path: '/workspace-terms', label: 'nav.workspaceTerms', permission: WORKSPACE_TERMS_PERMISSIONS.show },
] as const;

export const SETTINGS_OVERVIEW_PERMISSIONS = SETTINGS_OVERVIEW_LINKS.flatMap<VendorPermissionKey>(({ permission }) =>
  typeof permission === 'string' ? [permission] : [...permission],
);
