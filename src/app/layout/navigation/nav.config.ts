import { VENDOR_FLASH_SALES_SHOW } from '@features/flash-sales/vendor-flash-sales.permissions';
import { PRICE_LIST_AGREEMENTS_SHOW } from '@features/price-list-agreements/price-list-agreements.api';
import { NavItem } from '@core/models/nav-item.model';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { CORE_CONFIG_PAGE_PERMISSIONS } from '@features/core-config/core-config.permissions';
import { DASHBOARD_PERMISSIONS } from '@features/dashboard/dashboard.permissions';
import { FAQ_PERMISSIONS } from '@features/faqs/faqs.permissions';
import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { INVOICE_PERMISSIONS } from '@features/invoices/invoices.permissions';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { CATALOG_REFERENCE_PERMISSION_KEYS } from '@core/authorization/permission-keys';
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
 * Single source of truth for the sidebar. Every `route` here resolves to a real
 * lazy-loaded feature in `app.routes.ts`, so the sidebar never offers a link
 * that dead-ends.
 *
 * ## Why this order
 *
 * The tree follows the **order a vendor's money actually moves**, not the
 * alphabet and not the order the features happened to be built in:
 *
 * ```
 *   list something  →  sell it  →  fulfil it  →  get paid  →  hear about it
 *     Catalogue        Sell        Sell          Finance      Customers
 * ```
 *
 * Each of those phases is a `section` heading; the destinations inside a phase
 * are nested under the noun they belong to rather than being flattened into one
 * long rail. Inventory, Earnings and Reports have nested groups, so
 * `SidebarComponent` renders branches recursively.
 *
 * Phases, in order:
 *
 * | Section     | Answers                                           |
 * |-------------|---------------------------------------------------|
 * | Overview    | "How is the store doing right now?"                |
 * | Catalogue   | "What am I selling, and do I have it in stock?"    |
 * | Sell        | "What has been ordered, and where is it?"          |
 * | Finance     | "What have I earned, and when do I get it?"        |
 * | Customers   | "What are buyers saying about me?"                 |
 * | Insights    | "What do the numbers say over time?"               |
 * | Store       | "Who and what is this shop?"                       |
 * | Account     | "What needs my attention, and where is the help?"  |
 *
 * ## Conventions
 *
 * - A **group** (no `route`, has `children`) is a container only; it is hidden
 *   entirely when permission filtering empties it, at any depth.
 * - "My store" links to the one Vendor Profile route (`/vendor-profile`); its
 *   four sub-screens (profile, addresses, documents, payout accounts) are tabs
 *   *within* that page, not separate nav destinations.
 * - The Reports children address `/reports/:type` directly. The ten types are a
 *   client-side list (`REPORT_TYPES`) with no index endpoint, so surfacing them
 *   in the rail is the only place a vendor can discover them without knowing
 *   the URL — the report screen's own type picker is one click deeper.
 * - `/taxes` and the two `/notifications/*` routes carry **no** `permission` on
 *   purpose: their backend modules ship no `vendor_acl.php` and gate nothing.
 *   `nav.config.spec.ts` whitelists exactly those three.
 */
const SECTIONS = {
  overview: 'nav.sections.overview',
  catalogue: 'nav.sections.catalogue',
  sell: 'nav.sections.sell',
  finance: 'nav.sections.finance',
  customers: 'nav.sections.customers',
  insights: 'nav.sections.insights',
  store: 'nav.sections.store',
  account: 'nav.sections.account',
} as const;

export const NAV_ITEMS: readonly NavItem[] = [
  // ---------------------------------------------------------------- Overview
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: DASHBOARD_PERMISSIONS.show,
    section: SECTIONS.overview,
  },

  // --------------------------------------------------------------- Catalogue
  {
    label: 'nav.products',
    icon: 'ri-shopping-bag-3-line',
    section: SECTIONS.catalogue,
    children: [
      {
        label: 'nav.allProducts',
        icon: 'ri-list-check-2',
        route: '/products',
        permission: PRODUCT_PERMISSIONS.show,
      },
      {
        label: 'nav.brands',
        icon: 'ri-store-2-line',
        route: '/brands',
        permission: CATALOG_REFERENCE_PERMISSION_KEYS[0],
      },
      {
        label: 'nav.categories',
        icon: 'ri-folder-3-line',
        route: '/categories',
        permission: CATALOG_REFERENCE_PERMISSION_KEYS[1],
      },
      {
        label: 'nav.flashSales',
        icon: 'ri-flashlight-line',
        route: '/flash-sales',
        permission: VENDOR_FLASH_SALES_SHOW,
      },
      {
        label: 'priceListAgreements.title',
        icon: 'ri-price-tag-3-line',
        route: '/price-list-agreements',
        permission: PRICE_LIST_AGREEMENTS_SHOW,
      },
      {
        label: 'nav.inventory',
        icon: 'ri-archive-line',
        children: [
          {
            label: 'nav.stockBalances',
            icon: 'ri-archive-line',
            route: '/inventory',
            permission: INVENTORY_PERMISSIONS.balancesShow,
          },
          {
            label: 'nav.stockAdjustments',
            icon: 'ri-swap-box-line',
            route: '/inventory/adjustments',
            permission: INVENTORY_PERMISSIONS.adjustmentsCreate,
          },
        ],
      },
    ],
  },

  // -------------------------------------------------------------------- Sell
  {
    label: 'nav.orders',
    icon: 'ri-shopping-cart-2-line',
    route: '/orders',
    permission: ORDER_PERMISSIONS.show,
    section: SECTIONS.sell,
  },
  {
    // Everything that happens to an order *after* it is placed, in the order it
    // happens: it ships, it may come back, it may be paid back.
    label: 'nav.fulfilment',
    icon: 'ri-truck-line',
    section: SECTIONS.sell,
    children: [
      {
        label: 'nav.shipping',
        icon: 'ri-truck-line',
        route: '/shipping',
        permission: SHIPPING_PERMISSIONS.show,
      },
      {
        label: 'nav.returns',
        icon: 'ri-arrow-go-back-line',
        route: '/returns',
        permission: RETURN_PERMISSIONS.show,
      },
      {
        label: 'nav.refunds',
        icon: 'ri-refund-2-line',
        route: '/refunds',
        permission: REFUND_PERMISSIONS.show,
      },
    ],
  },

  // ----------------------------------------------------------------- Finance
  {
    // Three levels: what the marketplace takes (commissions), then what it
    // pays out and when (settlement runs → the payouts they produce).
    label: 'nav.earnings',
    icon: 'ri-line-chart-line',
    section: SECTIONS.finance,
    children: [
      {
        label: 'nav.commissions',
        icon: 'ri-percent-line',
        route: '/commissions',
        permission: COMMISSION_PERMISSIONS.show,
      },
      {
        label: 'nav.settlementsAndPayouts',
        icon: 'ri-wallet-3-line',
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
    ],
  },
  {
    label: 'nav.invoices',
    icon: 'ri-bill-line',
    route: '/invoices',
    permission: INVOICE_PERMISSIONS.show,
    section: SECTIONS.finance,
  },

  // --------------------------------------------------------------- Customers
  {
    label: 'nav.feedback',
    icon: 'ri-star-line',
    section: SECTIONS.customers,
    children: [
      {
        label: 'nav.reviews',
        icon: 'ri-chat-quote-line',
        route: '/reviews',
        permission: REVIEW_PERMISSIONS.show,
      },
      {
        label: 'nav.questions',
        icon: 'ri-question-answer-line',
        route: '/questions',
        permission: REVIEW_PERMISSIONS.show,
      },
    ],
  },

  // ---------------------------------------------------------------- Insights
  {
    // The ten report types, grouped the way a vendor thinks about them rather
    // than the flat alphabetical list `REPORT_TYPES` happens to declare.
    label: 'nav.reports',
    icon: 'ri-bar-chart-box-line',
    section: SECTIONS.insights,
    children: [
      {
        label: 'nav.reportGroups.sales',
        icon: 'ri-money-dollar-circle-line',
        children: [
          {
            label: 'reports.types.revenue',
            icon: 'ri-funds-line',
            route: '/reports/revenue',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'cohortReports.title',
            icon: 'ri-group-line',
            route: '/reports/customer-cohorts',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'shoppingFunnel.title',
            icon: 'ri-filter-line',
            route: '/reports/shopping-funnel',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.orders',
            icon: 'ri-shopping-cart-2-line',
            route: '/reports/orders',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.profit',
            icon: 'ri-pie-chart-line',
            route: '/reports/profit',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.coupons',
            icon: 'ri-coupon-3-line',
            route: '/reports/coupons',
            permission: REPORT_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.reportGroups.catalogue',
        icon: 'ri-shopping-bag-3-line',
        children: [
          {
            label: 'reports.types.products',
            icon: 'ri-price-tag-3-line',
            route: '/reports/products',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.inventory',
            icon: 'ri-archive-line',
            route: '/reports/inventory',
            permission: REPORT_PERMISSIONS.show,
          },
        ],
      },
      {
        label: 'nav.reportGroups.operations',
        icon: 'ri-settings-5-line',
        children: [
          {
            label: 'merchantLifecycle.title',
            icon: 'ri-store-3-line',
            route: '/reports/merchant-lifecycle',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'orderOperations.title',
            icon: 'ri-truck-line',
            route: '/reports/order-operations',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.payments',
            icon: 'ri-bank-card-line',
            route: '/reports/payments',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.shipping',
            icon: 'ri-truck-line',
            route: '/reports/shipping',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.refunds',
            icon: 'ri-refund-2-line',
            route: '/reports/refunds',
            permission: REPORT_PERMISSIONS.show,
          },
          {
            label: 'reports.types.users',
            icon: 'ri-user-3-line',
            route: '/reports/users',
            permission: REPORT_PERMISSIONS.show,
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------- Store
  {
    label: 'nav.myStore',
    icon: 'ri-store-2-line',
    route: '/vendor-profile',
    permission: VENDOR_PROFILE_PERMISSIONS.profileView,
    section: SECTIONS.store,
  },
  {
    label: 'nav.team',
    icon: 'ri-team-line',
    section: SECTIONS.store,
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
    // Read-only reference/configuration surfaces: tax rates, the platform-wide
    // storefront config, and this workspace's commercial terms.
    label: 'nav.reference',
    icon: 'ri-database-2-line',
    section: SECTIONS.store,
    children: [
      {
        label: 'nav.taxes',
        icon: 'ri-price-tag-3-line',
        route: '/taxes',
      },
      {
        label: 'settingsOverview.title',
        icon: 'ri-settings-2-line',
        route: '/settings-overview',
        permission: SETTINGS_OVERVIEW_PERMISSIONS,
      },
      {
        label: 'nav.storeConfiguration',
        icon: 'ri-settings-3-line',
        route: '/store-configuration',
        permission: CORE_CONFIG_PAGE_PERMISSIONS,
      },
      {
        label: 'nav.workspaceTerms',
        icon: 'ri-file-list-3-line',
        route: '/workspace-terms',
        permission: WORKSPACE_TERMS_PERMISSIONS.show,
      },
      {
        label: 'nav.discovery',
        icon: 'ri-store-3-line',
        route: '/discovery',
        permission: 'vendor.discovery.manage',
      },
      {
        label: 'operations.title',
        icon: 'ri-briefcase-line',
        route: '/marketplace-operations',
        permission: 'vendor.marketplace-operations.show',
      },
    ],
  },

  // ----------------------------------------------------------------- Account
  {
    // Ungated on purpose — a vendor admin owns their own inbox and their own
    // subscription preferences, and `Modules/Notification` ships no
    // `vendor_acl.php` to check.
    label: 'nav.notifications',
    icon: 'ri-notification-3-line',
    section: SECTIONS.account,
    children: [
      {
        label: 'nav.notificationsInbox',
        icon: 'ri-inbox-line',
        route: '/notifications/inbox',
      },
      {
        label: 'nav.notificationPreferences',
        icon: 'ri-equalizer-line',
        route: '/notifications/preferences',
      },
    ],
  },
  {
    label: 'nav.faqs',
    icon: 'ri-question-line',
    route: '/faqs',
    permission: FAQ_PERMISSIONS.show,
    section: SECTIONS.account,
  },
];
