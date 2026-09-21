import { NavItem } from '@core/models/nav-item.model';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { CORE_CONFIG_PERMISSIONS } from '@features/core-config/core-config.permissions';
import { DASHBOARD_PERMISSIONS } from '@features/dashboard/dashboard.permissions';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { REPORT_PERMISSIONS } from '@features/reports/reports.permissions';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { SHIPPING_PERMISSIONS } from '@features/shipping/shipping.permissions';
import {
  PAYOUT_PERMISSIONS,
  SETTLEMENT_PERMISSIONS,
} from '@features/settlements/settlements.permissions';
import {
  VENDOR_ROLE_PERMISSIONS,
  VENDOR_STAFF_PERMISSIONS,
} from '@features/vendor-admin/vendor-admin.permissions';
import { VENDOR_PROFILE_PERMISSIONS } from '@features/vendor-profile/vendor-profile.permissions';
import { WORKSPACE_TERMS_PERMISSIONS } from '@features/workspace-terms/workspace-terms.permissions';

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
  {
    label: 'nav.inventory',
    icon: 'ri-archive-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.stockBalances',
        icon: 'ri-archive-line',
        route: '/inventory',
        permission: INVENTORY_PERMISSIONS.balancesShow,
      },
      {
        // Gated on `adjustments.create` because the backend gates its own
        // `index` on that key — see `inventory-adjustment-list.component.ts`.
        // A role without it would only reach a 403.
        label: 'nav.stockAdjustments',
        icon: 'ri-swap-box-line',
        route: '/inventory/adjustments',
        permission: INVENTORY_PERMISSIONS.adjustmentsCreate,
      },
    ],
  },
  {
    label: 'nav.shipping',
    icon: 'ri-truck-line',
    route: '/shipping',
    permission: SHIPPING_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.returns',
    icon: 'ri-arrow-go-back-line',
    route: '/returns',
    permission: RETURN_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.refunds',
    icon: 'ri-refund-2-line',
    route: '/refunds',
    permission: REFUND_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.commissions',
    icon: 'ri-percent-line',
    route: '/commissions',
    permission: COMMISSION_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.settlements',
    icon: 'ri-wallet-3-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.settlements',
        icon: 'ri-file-list-3-line',
        route: '/settlements',
        permission: SETTLEMENT_PERMISSIONS.show,
      },
      {
        label: 'nav.payouts',
        icon: 'ri-bank-card-line',
        route: '/payouts',
        permission: PAYOUT_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.invoices',
    icon: 'ri-bill-line',
    route: '/invoices',
    permission: INVOICE_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.reviews',
    icon: 'ri-star-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'reviews.title',
        icon: 'ri-chat-quote-line',
        route: '/reviews',
        permission: REVIEW_PERMISSIONS.show,
      },
      {
        label: 'reviews.questions.title',
        icon: 'ri-question-answer-line',
        route: '/questions',
        permission: REVIEW_PERMISSIONS.show,
      },
    ],
  },
  {
    label: 'nav.reports',
    icon: 'ri-bar-chart-box-line',
    route: '/reports',
    permission: REPORT_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
  {
    label: 'nav.team',
    icon: 'ri-team-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.staff',
        icon: 'ri-user-settings-line',
        route: '/vendor-staff',
        permission: VENDOR_STAFF_PERMISSIONS.show,
      },
      {
        label: 'nav.roles',
        icon: 'ri-shield-user-line',
        route: '/vendor-roles',
        permission: VENDOR_ROLE_PERMISSIONS.show,
      },
    ],
  },
  {
    // Read-only reference/configuration surfaces added once each backend
    // module got vendor-api coverage: tax rates, the platform-wide storefront
    // config (+ colors/tags reference tables), and this workspace's
    // commercial terms.
    label: 'nav.reference',
    icon: 'ri-database-2-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.taxes',
        icon: 'ri-price-tag-3-line',
        route: '/taxes',
      },
      {
        label: 'nav.storeConfiguration',
        icon: 'ri-settings-3-line',
        route: '/store-configuration',
        permission: CORE_CONFIG_PERMISSIONS.configsShow,
      },
      {
        label: 'nav.workspaceTerms',
        icon: 'ri-file-list-3-line',
        route: '/workspace-terms',
        permission: WORKSPACE_TERMS_PERMISSIONS.show,
      },
    ],
  },
  {
    // Help/support, kept last — no header/footer help menu exists in this
    // app to project it into instead (header is out of scope for this pass).
    label: 'nav.faqs',
    icon: 'ri-question-answer-line',
    route: '/faqs',
    permission: FAQ_PERMISSIONS.show,
    section: MAIN_SECTION,
  },
];
