import { NavItem } from '@core/models/nav-item.model';
import { DASHBOARD_PERMISSIONS } from '@features/dashboard/dashboard.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { VENDOR_PROFILE_PERMISSIONS } from '@features/vendor-profile/vendor-profile.permissions';

/**
 * Single source of truth for the sidebar, driven entirely by what Phase 1
 * actually implements — every `route` here resolves to a real lazy-loaded
 * feature, so the sidebar never offers a link that dead-ends.
 *
 * "My Store" links to the one Vendor Profile route (`/vendor-profile`); its
 * four sub-screens (profile, addresses, documents, payout accounts) are tabs
 * *within* that page (`app-detail-tabs`, query-param-driven), not separate
 * nav destinations — `NavItem` has no `queryParams` field, and the tabbed
 * page already exposes all four on entry.
 *
 * Groups still to come as later phases land: Inventory, Returns, Refunds,
 * Shipping, Commission, Settlements, Invoices, Reviews, Reports,
 * Notifications, and staff/roles management — see the Phase 1 plan.
 */
const MAIN_SECTION = 'nav.sections.main';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: DASHBOARD_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.products',
    icon: 'ri-shopping-bag-3-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.allProducts',
        icon: 'ri-list-check-2',
        route: '/products',
        permission: PRODUCT_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.orders',
    icon: 'ri-shopping-cart-2-line',
    route: '/orders',
    permission: ORDER_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.myStore',
    icon: 'ri-store-2-line',
    route: '/vendor-profile',
    permission: VENDOR_PROFILE_PERMISSIONS.profileView,
    section: MAIN_SECTION,
  },
];
