import {
  CATALOG_REFERENCE_PERMISSION_KEYS,
  PERMISSION_KEYS,
  REFERENCE_SURFACE_PERMISSION_KEYS,
} from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { NAV_ITEMS } from './nav.config';

function flatten(items: readonly NavItem[]): NavItem[] {
  return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

/**
 * The routes that are deliberately **not** gated, because the backend gates
 * nothing behind them. Inventing a key here would hide from a vendor something
 * the API will happily serve them.
 *
 * `Modules/Notification/routes/vendor-api.php:20` wraps every route in a single
 * `auth:vendor-api` group with no permission middleware, and the module ships
 * only `config/acl.php` — no `vendor_acl.php` — so a vendor's own inbox and
 * their own subscription preferences have no key to check.
 *
 * `Modules/Tax/routes/vendor-api.php` exposes a read-only `index`/`show` pair
 * with no permission middleware, and `Modules/Tax/config/` ships `acl.php` and
 * `tenant_acl.php` but no `vendor_acl.php`. Tax rates are reference data every
 * vendor needs in order to read their own orders, so this is intentional on the
 * backend's part; `app.routes.ts` carries the matching note on the route itself.
 *
 * Modules/Category/routes/vendor-api.php and its CategoryController expose
 * the active catalog to authenticated vendors in the selected workspace.
 */
const UNGATED_ROUTES: readonly string[] = [
  '/categories',
  '/notifications/inbox',
  '/notifications/preferences',
  '/taxes',
];

/**
 * VendorPermissionKey includes all three catalogues. A navigation entry
 * may use any verified grant, including the brand catalog's brands.show.
 */
const KNOWN_PERMISSION_KEYS: readonly string[] = [
  ...PERMISSION_KEYS,
  ...REFERENCE_SURFACE_PERMISSION_KEYS,
  ...CATALOG_REFERENCE_PERMISSION_KEYS,
];

describe('NAV_ITEMS vendor information architecture', () => {
  it('exposes the category catalog without granting access to brands', () => {
    const entries = flatten(NAV_ITEMS);
    expect(entries.find((item) => item.route === '/categories')).toMatchObject({
      label: 'nav.categories',
    });
    expect(entries.find((item) => item.route === '/categories')?.permission).toBeUndefined();
    expect(entries.find((item) => item.route === '/brands')?.permission).toBe('brands.show');
  });

  it('gates every routed entry on a generated vendor permission key', () => {
    const routed = flatten(NAV_ITEMS).filter(
      (item) => item.route && !UNGATED_ROUTES.includes(item.route),
    );

    expect(routed.length).toBeGreaterThan(0);
    for (const item of routed) {
      const keys = Array.isArray(item.permission)
        ? item.permission
        : item.permission
          ? [item.permission]
          : [];

      expect(keys.length, `${item.route} has no permission`).toBeGreaterThan(0);
      for (const key of keys) {
        expect(KNOWN_PERMISSION_KEYS, `${item.route} -> ${key}`).toContain(key);
      }
    }
  });

  it('exposes no platform-admin destination', () => {
    // The vendor guard owns none of these: the acting vendor/tenant workspace
    // is implicit, so there is no tenant list, no platform settings, and no
    // system-admin back office. `/vendor-staff` and `/vendor-roles` ARE this
    // surface's own legitimate routes (a vendor's own staff/roles management),
    // not platform-admin destinations — unlike on the tenant dashboard this
    // spec was originally copied from.
    const forbidden = [
      '/tenants',
      '/admins',
      '/roles',
      '/vendors',
      '/platform-settings',
      '/feature-flags',
    ];
    const routes = flatten(NAV_ITEMS).map((item) => item.route);

    for (const route of forbidden) {
      expect(routes, `${route} is a platform-admin route`).not.toContain(route);
    }
  });

  it('starts at the dashboard', () => {
    expect(NAV_ITEMS[0]?.route).toBe('/dashboard');
    expect(NAV_ITEMS[0]?.permission).toBe('dashboard.show');
  });
});
