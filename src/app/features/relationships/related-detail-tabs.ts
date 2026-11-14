import { INVENTORY_PERMISSIONS } from '@features/inventory/inventory.permissions';
import { INVENTORY_FILTER_SPEC } from '@features/inventory/models/inventory-filters.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { ORDER_FILTER_SPEC } from '@features/orders/models/order-filters.model';
import { REVIEW_PERMISSIONS } from '@features/reviews/reviews.permissions';
import { QUESTION_FILTER_SPEC } from '@features/reviews/models/question-filters.model';
import { REVIEW_FILTER_SPEC } from '@features/reviews/models/review-filters.model';
import { REFUND_PERMISSIONS } from '@features/refunds/refunds.permissions';
import { REFUND_FILTER_SPEC } from '@features/refunds/models/refund-filters.model';
import { RETURN_PERMISSIONS } from '@features/returns/returns.permissions';
import { RETURN_FILTER_SPEC } from '@features/returns/models/return-filters.model';
import { SHIPPING_PERMISSIONS } from '@features/shipping/shipping.permissions';
import { SHIPMENT_FILTER_SPEC } from '@features/shipping/models/shipment-filters.model';
import { COMMISSION_PERMISSIONS } from '@features/commissions/commissions.permissions';
import { COMMISSION_FILTER_SPEC } from '@features/commissions/models/commission-filters.model';
import { VENDOR_STAFF_PERMISSIONS } from '@features/vendor-admin/vendor-admin.permissions';
import { VENDOR_ADMIN_FILTER_SPEC } from '@features/vendor-admin/models/vendor-admin-filters.model';
import { EntityType } from '@shared/utils/entity-destinations';
import { FilterSpec } from '@shared/utils/list-query';
import { RelatedListTab } from '@shared/utils/related-list';

/**
 * One entry per list that can be embedded as a related tab.
 *
 * `load` is a dynamic import, so a detail page pays for a related list's
 * bundle only when the tab is actually opened — and so this registry can
 * reference every feature without creating an eager import cycle between
 * them. `filters` is the list's own `FilterSpec`: `app-detail-tabs` uses it to
 * clear the sibling tabs' list-query params when the tab changes, so a
 * `?status=` left over from one tab cannot silently narrow the next one.
 *
 * Every entry here is a list component that reads `RELATED_LIST_SCOPE` into
 * `ListPageController`'s `fixedFilters`. That is the load-bearing half: a list
 * that ignored the scope would render the vendor's ENTIRE unscoped list under
 * one record's name. Do not add an entry before its component does that.
 */
const lists = {
  orders: {
    labelKey: 'nav.orders',
    icon: 'ri-shopping-cart-2-line',
    permission: ORDER_PERMISSIONS.show,
    filters: ORDER_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/orders/pages/order-list/order-list.component').then(
        (m) => m.OrderListComponent,
      ),
  },
  'inventory-balances': {
    labelKey: 'nav.inventoryBalances',
    icon: 'ri-archive-line',
    permission: INVENTORY_PERMISSIONS.balancesShow,
    filters: INVENTORY_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import(
        '@features/inventory/pages/inventory-balance-list/inventory-balance-list.component'
      ).then((m) => m.InventoryBalanceListComponent),
  },
  reviews: {
    labelKey: 'nav.reviews',
    icon: 'ri-chat-quote-line',
    permission: REVIEW_PERMISSIONS.show,
    filters: REVIEW_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/reviews/pages/review-list/review-list.component').then(
        (m) => m.ReviewListComponent,
      ),
  },
  questions: {
    labelKey: 'nav.questions',
    icon: 'ri-question-answer-line',
    permission: REVIEW_PERMISSIONS.show,
    filters: QUESTION_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/reviews/pages/question-list/question-list.component').then(
        (m) => m.QuestionListComponent,
      ),
  },
  refunds: {
    labelKey: 'nav.refunds',
    icon: 'ri-refund-2-line',
    permission: REFUND_PERMISSIONS.show,
    filters: REFUND_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/refunds/pages/refund-list/refund-list.component').then(
        (m) => m.RefundListComponent,
      ),
  },
  returns: {
    labelKey: 'nav.returns',
    icon: 'ri-arrow-go-back-line',
    permission: RETURN_PERMISSIONS.show,
    filters: RETURN_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/returns/pages/return-list/return-list.component').then(
        (m) => m.ReturnListComponent,
      ),
  },
  shipments: {
    labelKey: 'nav.shipments',
    icon: 'ri-truck-line',
    permission: SHIPPING_PERMISSIONS.show,
    filters: SHIPMENT_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/shipping/pages/shipment-list/shipment-list.component').then(
        (m) => m.ShipmentListComponent,
      ),
  },
  commissions: {
    labelKey: 'nav.commissions',
    icon: 'ri-percent-line',
    permission: COMMISSION_PERMISSIONS.show,
    filters: COMMISSION_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/commissions/pages/commission-list/commission-list.component').then(
        (m) => m.CommissionListComponent,
      ),
  },
  'vendor-staff': {
    labelKey: 'nav.vendorStaff',
    icon: 'ri-team-line',
    permission: VENDOR_STAFF_PERMISSIONS.show,
    filters: VENDOR_ADMIN_FILTER_SPEC as FilterSpec<object>,
    load: () =>
      import('@features/vendor-admin/pages/vendor-admin-list/vendor-admin-list.component').then(
        (m) => m.VendorAdminListComponent,
      ),
  },
} as const satisfies Record<string, Omit<RelatedListTab, 'id' | 'scope' | 'inputs'>>;

const NO_TABS: readonly RelatedListTab[] = Object.freeze([]);

/**
 * Descriptors are pure in `(type, id)`, so they are memoized.
 *
 * Why this matters: a detail page computes its tabs from the loaded record, so
 * every parent reload (a submit-for-review refresh, a locale flip, a status
 * change) recomputes them. A freshly built array would change the identity of
 * `[relatedTabs]`, and therefore of the `[tab]` input that `app-related-list`
 * watches in an effect — tearing down whichever related list is open and
 * refetching its page, losing the user's scroll and pager position for a
 * change that had nothing to do with the tab. Returning the identical frozen
 * array keeps the open list mounted.
 *
 * The cache is bounded to {@link TAB_CACHE_LIMIT} entries (oldest evicted
 * first): only visited records are keyed, and a long browsing session must not
 * accumulate descriptors for records nobody is looking at any more.
 */
const tabCache = new Map<string, readonly RelatedListTab[]>();
const TAB_CACHE_LIMIT = 16;

/**
 * The related lists a detail page of `type` may embed, scoped to record `id`.
 *
 * Only relationships whose scope is enforced **server-side** inside the
 * vendor's own scope are listed — an ignored query parameter would turn a
 * scoped tab into the vendor's whole list under one record's name.
 */
export function relatedDetailTabs(
  type: EntityType,
  id: number | null | undefined,
): readonly RelatedListTab[] {
  if (!id || !Number.isSafeInteger(id) || id < 1) return NO_TABS;

  const cacheKey = `${type}:${id}`;
  const cached = tabCache.get(cacheKey);
  if (cached) return cached;

  const tabs = buildRelatedDetailTabs(type, id);
  if (tabCache.size >= TAB_CACHE_LIMIT) {
    tabCache.delete(tabCache.keys().next().value as string);
  }
  tabCache.set(cacheKey, tabs);
  return tabs;
}

function buildRelatedDetailTabs(type: EntityType, id: number): readonly RelatedListTab[] {
  const tab = (
    key: keyof typeof lists,
    filter: string,
    inputs?: Record<string, unknown>,
  ): RelatedListTab => ({
    ...lists[key],
    id: key,
    scope: filter ? { [filter]: id } : {},
    inputs,
  });

  switch (type) {
    case 'order':
      // Every filter below is applied by the vendor backend *after* it merges
      // the vendor/tenant keys in last, so each can only narrow:
      //   RefundFilter::orderId()              — where('order_id').
      //   ReturnRequestFilter::orderId()       — where('order_id').
      //   ShipmentFilter::orderId()            — whitelisted in the vendor
      //                                          controller's only([...]).
      //   OrderItemCommissionFilter::orderId() — where('order_id').
      return [
        tab('refunds', 'orderId'),
        tab('returns', 'orderId'),
        tab('shipments', 'orderId'),
        tab('commissions', 'orderId'),
      ];
    case 'product':
      // Every filter below is applied by the vendor backend *after* it merges
      // the vendor/tenant keys in last, so each can only narrow:
      //   InventoryBalanceFilter::productId() — this product's variant stock.
      //   OrderFilter::productId()            — whereHas('items', product_id).
      //   ReviewFilter::productId()           — product_id equality.
      //   ProductQuestionFilter::productId()  — product_id equality.
      return [
        tab('inventory-balances', 'productId'),
        tab('reviews', 'productId'),
        tab('questions', 'productId'),
        tab('orders', 'productId'),
      ];
    case 'vendorRole':
      // Every filter below is applied by the vendor backend *after* it merges
      // the vendor/tenant keys in last, so each can only narrow:
      //   VendorAdminFilter::roleId() — where('role_id'), inside the forced
      //     `vendorId` = auth context scope (VendorAdminController::indexFilters
      //     merges the vendor key in last).
      return [tab('vendor-staff', 'roleId')];
    default:
      // Every other detail page either embeds its relations itself (the
      // commission page provides RELATED_LIST_SCOPE directly) or has no list
      // whose scope this dashboard can prove. Add a case only alongside a
      // verified server-side filter.
      return NO_TABS;
  }
}
