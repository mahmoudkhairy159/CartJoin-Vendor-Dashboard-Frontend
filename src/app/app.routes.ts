import { VENDOR_FLASH_SALES_SHOW } from '@features/flash-sales/vendor-flash-sales.permissions';
import { PRICE_LIST_AGREEMENTS_SHOW } from '@features/price-list-agreements/price-list-agreements.api';
import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { authGuard } from '@core/guards/auth.guard';
import { devToolsGuard } from '@core/guards/dev-tools.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { SETTINGS_OVERVIEW_PERMISSIONS } from '@features/settings-overview/settings-overview-links';
import { workspaceGuard } from '@core/guards/workspace.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { BRAND_PERMISSIONS } from '@features/brands/brands.permissions';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { CORE_CONFIG_PAGE_PERMISSIONS } from '@features/core-config/core-config.permissions';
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
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { flattenNavLinks } from '@layout/navigation/nav-tree.utils';

const landingPages = flattenNavLinks(NAV_ITEMS);

/**
 * Application routes.
 *
 * Two top-level branches: the unauthenticated `auth` area, and the shell every
 * signed-in screen renders inside. Unlike the tenant/admin dashboards, the
 * shell is gated by **two** guards in sequence: `authGuard` (is there a
 * session at all) then `workspaceGuard` (has an active tenant workspace been
 * selected yet) — a vendor admin can be signed in but still need to pick or
 * wait on a workspace, so the shell must not render before that resolves.
 *
 * Each feature is a lazy child of the shell, gated by `permissionGuard`
 * reading `data.permission`, and carries `title` / `breadcrumb` i18n keys.
 *
 * Phase 1 scope: Dashboard, Vendor Profile/Settings, Products, Orders, plus
 * the vendor admin's own account settings. Later phases add Inventory,
 * Returns, Refunds, Shipping, Commission, Settlements, Invoices, Reviews,
 * Reports, Notifications, and staff/roles management — see
 * `C:\Users\mahmo\.claude\plans\angular-multitenancy-ecommerce-vendor-da-enumerated-squirrel.md`.
 */
export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('@features/auth/auth.routes').then((module) => module.authRoutes),
  },
  {
    path: '',
    canMatch: [authGuard, workspaceGuard],
    loadComponent: () =>
      import('@layout/dashboard-layout/dashboard-layout.component').then(
        (module) => module.DashboardLayoutComponent,
      ),
    children: [
      {
        path: 'fulfillment/orders/:id',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('@features/fulfillment/packing-page.component').then(m => m.PackingPageComponent),
        data: { permission: SHIPPING_PERMISSIONS.show, title: 'packing.title', breadcrumb: 'packing.title' },
      },
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => {
          const role = inject(SessionStore).vendorAdmin()?.role;
          const permissions = inject(PermissionService);
          return (
            landingPages.find(({ permission }) => permissions.hasAny(role, permission))?.route ??
            '/profile'
          );
        },
      },
      {
        path: 'dashboard',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/dashboard/dashboard.component').then(
            (module) => module.DashboardComponent,
          ),
        data: {
          permission: DASHBOARD_PERMISSIONS.show,
          title: 'dashboard.title',
          breadcrumb: 'dashboard.title',
        },
      },
      {
        path: 'discovery',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/discovery/discovery.component').then((m) => m.DiscoveryComponent),
        data: { permission: 'vendor.discovery.manage', title: 'nav.discovery', breadcrumb: 'nav.discovery' },
      },
      {
        path: 'marketplace-operations',
        canMatch: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('@features/marketplace-operations/operations.component').then(
            (module) => module.OperationsComponent,
          ),
        data: {
          permission: 'vendor.marketplace-operations.show',
          title: 'operations.title',
          breadcrumb: 'operations.title',
        },
      },
      {
        path: 'flash-sales',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/flash-sales/vendor-flash-sales.component').then((feature) => feature.VendorFlashSalesComponent),
        data: { permission: VENDOR_FLASH_SALES_SHOW, title: 'nav.flashSales', breadcrumb: 'nav.flashSales' },
      },
      {
        path: 'price-list-agreements',
        canMatch: [permissionGuard],
        loadComponent: () => import('@features/price-list-agreements/price-list-agreements.component').then((feature) => feature.PriceListAgreementsComponent),
        data: { permission: PRICE_LIST_AGREEMENTS_SHOW, title: 'priceListAgreements.title', breadcrumb: 'priceListAgreements.title' },
      },
      {
        path: 'products',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/products/products.routes').then((module) => module.productsRoutes),
        data: {
          permission: PRODUCT_PERMISSIONS.show,
          title: 'products.title',
          breadcrumb: 'products.title',
        },
      },
      {
        path: 'orders',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/orders/orders.routes').then((module) => module.ordersRoutes),
        data: {
          permission: ORDER_PERMISSIONS.show,
          title: 'orders.title',
          breadcrumb: 'orders.title',
        },
      },
      {
        path: 'inventory',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/inventory/inventory.routes').then((module) => module.inventoryRoutes),
        data: {
          permission: [INVENTORY_PERMISSIONS.balancesShow, INVENTORY_PERMISSIONS.adjustmentsCreate],
          title: 'inventory.title',
          breadcrumb: 'inventory.title',
        },
      },
      {
        path: 'returns',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/returns/returns.routes').then((module) => module.returnsRoutes),
        data: {
          permission: RETURN_PERMISSIONS.show,
          title: 'returns.title',
          breadcrumb: 'returns.title',
        },
      },
      {
        path: 'refunds',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/refunds/refunds.routes').then((module) => module.refundsRoutes),
        data: {
          permission: REFUND_PERMISSIONS.show,
          title: 'refunds.title',
          breadcrumb: 'refunds.title',
        },
      },
      {
        path: 'shipping',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/shipping/shipping.routes').then((module) => module.shippingRoutes),
        data: {
          permission: SHIPPING_PERMISSIONS.show,
          title: 'shipping.title',
          breadcrumb: 'shipping.title',
        },
      },
      {
        path: 'vendor-staff',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-admin/staff.routes').then((module) => module.staffRoutes),
        data: {
          permission: VENDOR_STAFF_PERMISSIONS.show,
          title: 'vendorStaff.list.title',
          breadcrumb: 'vendorStaff.list.title',
        },
      },
      {
        path: 'vendor-roles',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-admin/roles.routes').then((module) => module.rolesRoutes),
        data: {
          permission: VENDOR_ROLE_PERMISSIONS.show,
          title: 'vendorRoles.list.title',
          breadcrumb: 'vendorRoles.list.title',
        },
      },
      {
        path: 'commissions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/commissions/commissions.routes').then(
            (module) => module.commissionsRoutes,
          ),
        data: {
          permission: COMMISSION_PERMISSIONS.show,
          title: 'commissions.title',
          breadcrumb: 'commissions.title',
        },
      },
      {
        path: 'settlements',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/settlements.routes').then(
            (module) => module.settlementsRoutes,
          ),
        data: {
          permission: SETTLEMENT_PERMISSIONS.show,
          title: 'settlements.title',
          breadcrumb: 'settlements.title',
        },
      },
      {
        path: 'payouts',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/settlements/payouts.routes').then((module) => module.payoutsRoutes),
        data: {
          permission: PAYOUT_PERMISSIONS.show,
          title: 'settlements.payouts.title',
          breadcrumb: 'settlements.payouts.title',
        },
      },
      {
        path: 'invoices',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/invoices/invoices.routes').then((module) => module.invoicesRoutes),
        data: {
          permission: INVOICE_PERMISSIONS.show,
          title: 'invoices.title',
          breadcrumb: 'invoices.title',
        },
      },
      {
        path: 'reviews',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.reviewsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.show,
          title: 'reviews.title',
          breadcrumb: 'reviews.title',
        },
      },
      {
        path: 'questions',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reviews/reviews.routes').then((module) => module.questionsRoutes),
        data: {
          permission: REVIEW_PERMISSIONS.show,
          title: 'reviews.questions.title',
          breadcrumb: 'reviews.questions.title',
        },
      },
      {
        // `Modules/Tax/routes/vendor-api.php` ships no `config/vendor_acl.php`
        // — no permission key exists to gate on, so (like `/profile` and
        // `/notifications`) this route carries no `canMatch`/`data.permission`.
        path: 'taxes',
        loadChildren: () =>
          import('@features/taxes/taxes.routes').then((module) => module.taxesRoutes),
        data: { title: 'taxes.title', breadcrumb: 'taxes.title' },
      },
      {
        path: 'faqs',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/faqs/faqs.routes').then((module) => module.faqsRoutes),
        data: {
          permission: FAQ_PERMISSIONS.show,
          title: 'faqs.title',
          breadcrumb: 'faqs.title',
        },
      },
      {
        // `Modules/Brand/config/vendor_acl.php` declares the real, enforced
        // `brands.show` key (unlike `/categories`, whose module ships no
        // `vendor_acl.php`) — so this route is gated like every other key'd
        // surface, keeping it in step with its `nav.config.ts` entry.
        path: 'brands',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/brands/brands.routes').then((module) => module.brandsRoutes),
        data: {
          permission: BRAND_PERMISSIONS.show,
          title: 'brands.title',
          breadcrumb: 'brands.title',
        },
      },
      {
        path: 'categories',
        loadChildren: () =>
          import('@features/categories/categories.routes').then(
            (module) => module.categoriesRoutes,
          ),
        data: { title: 'categories.title', breadcrumb: 'categories.title' },
      },
      {
        path: 'settings-overview',
        canMatch: [permissionGuard],
        loadComponent: () =>
          import('@features/settings-overview/settings-overview.component').then((module) => module.SettingsOverviewComponent),
        data: {
          permission: SETTINGS_OVERVIEW_PERMISSIONS,
          title: 'settingsOverview.title',
          breadcrumb: 'settingsOverview.title',
        },
      },
      {
        path: 'store-configuration',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/core-config/core-config.routes').then(
            (module) => module.coreConfigRoutes,
          ),
        data: {
          permission: CORE_CONFIG_PAGE_PERMISSIONS,
          title: 'coreConfig.title',
          breadcrumb: 'coreConfig.title',
        },
      },
      {
        path: 'workspace-terms',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/workspace-terms/workspace-terms.routes').then(
            (module) => module.workspaceTermsRoutes,
          ),
        data: {
          permission: WORKSPACE_TERMS_PERMISSIONS.show,
          title: 'workspaceTerms.title',
          breadcrumb: 'workspaceTerms.title',
        },
      },
      {
        path: 'reports',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/reports/reports.routes').then((module) => module.reportsRoutes),
        data: {
          permission: [REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export],
          title: 'reports.title',
          breadcrumb: 'reports.title',
        },
      },
      {
        // No `canMatch`/permission: every signed-in vendor admin owns their own
        // inbox and subscription preferences — same reasoning as `profile`.
        path: 'notifications',
        loadChildren: () =>
          import('@features/notifications/notifications.routes').then(
            (module) => module.notificationsRoutes,
          ),
        data: { title: 'notifications.inbox.title', breadcrumb: 'notifications.inbox.title' },
      },
      {
        path: 'vendor-profile',
        canMatch: [permissionGuard],
        loadChildren: () =>
          import('@features/vendor-profile/vendor-profile.routes').then(
            (module) => module.vendorProfileRoutes,
          ),
        data: {
          permission: VENDOR_PROFILE_PERMISSIONS.profileView,
          title: 'vendorProfile.title',
          breadcrumb: 'vendorProfile.title',
        },
      },
      {
        // No `canMatch`: every signed-in vendor admin owns their own account
        // settings, regardless of role/permissions — same reasoning as the
        // tenant dashboard's `profile` route.
        path: 'profile',
        loadChildren: () =>
          import('@features/profile/profile.routes').then((module) => module.profileRoutes),
        data: { title: 'accountSettings.title', breadcrumb: 'accountSettings.title' },
      },
      {
        path: 'dev/style-guide',
        canMatch: [devToolsGuard],
        loadComponent: () =>
          import('@dev/style-guide/style-guide.component').then(
            (module) => module.StyleGuideComponent,
          ),
        data: { title: 'Style guide' },
      },
      // Both error pages render inside the shell, so a denied or mistyped URL
      // keeps the sidebar and header: the reader can go somewhere else without
      // first finding the one "back to dashboard" button. `permissionGuard`
      // redirects to `/forbidden`, which resolves here through the shell's
      // empty-path prefix.
      {
        path: 'forbidden',
        loadComponent: () =>
          import('@features/forbidden/forbidden.component').then(
            (module) => module.ForbiddenComponent,
          ),
        data: { title: 'errors.forbidden.title', breadcrumb: 'errors.forbidden.title' },
      },
      {
        path: '**',
        loadComponent: () =>
          import('@features/not-found/not-found.component').then(
            (module) => module.NotFoundComponent,
          ),
        data: { title: 'errors.notFound.title', breadcrumb: 'errors.notFound.title' },
      },
    ],
  },
  // Reached only when the shell did not match, which `authGuard`/`workspaceGuard`
  // turns into a login or workspace-selection redirect; it remains as the last
  // line for any URL the shell declines. With no chrome around it the page owns
  // the viewport.
  {
    path: '**',
    loadComponent: () =>
      import('@features/not-found/not-found.component').then((module) => module.NotFoundComponent),
    data: { title: 'errors.notFound.title', fullscreen: true },
  },
];
