import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `ReviewResponseController::index` forwards the request's query string into
 * `ReviewFilter` (`Modules/Review/App/Filters/ReviewFilter.php`), merging the
 * vendor's own product scope in last so the caller can never widen it.
 *
 * `search` matches `title`/`body`/the customer's `name`/`email` on the
 * backend, but `ReviewResource` never exposes the customer's name or email
 * (`user_id` is numeric only) — this control is documented and labelled as a
 * title/body search from this dashboard's point of view.
 *
 * `userId`/`tenantId` also exist on the backend filter but are not surfaced
 * here — the vendor's own scope already narrows to their products, and there
 * is no customer picker on this list.
 */
export interface ReviewFilters {
  status: ReviewStatus;
  rating: number;
  isVerifiedPurchase: 0 | 1;
  /**
   * `ReviewFilter::productId()` (`Modules/Review/App/Filters/ReviewFilter.php:34`)
   * — plain `product_id` equality, applied **server-side**.
   *
   * It reaches the query on this guard today:
   * `ReviewResponseController::index` forwards `$request->query()` whole into
   * `ReviewService::listForVendor` →
   * `ReviewRepository::listForVendor`, which calls
   * `whereOwnedByVendor($vendorId, $tenantId)` **first** and only then
   * `->filter($filters)`. So `productId` can only ever narrow inside the
   * vendor's own scope — a caller cannot widen or escape it, and passing
   * another vendor's product id yields an empty page rather than a leak.
   *
   * No filter-bar control: this is a relationship scope key (a product detail
   * page supplies it through `RELATED_LIST_SCOPE`), not something the vendor
   * picks by hand on the reviews queue.
   *
   * ⚠️ Were a backend to drop `ReviewFilter::productId()`, EloquentFilter
   * would silently **ignore** the parameter and the "reviews for this product"
   * view would quietly become the vendor's entire review list. Any screen that
   * presents this as a product-scoped list must treat the filter's existence
   * as load-bearing, not decorative.
   */
  productId: number;
  /**
   * `ReviewFilter::hasResponse` — splits the queue into "replied" (1) and
   * "awaiting reply" (0), which is the vendor's whole job on this screen.
   *
   * A **vendor** reply specifically: a review may also carry a tenant
   * store-reply, which is not this vendor's outstanding work. Omit the filter
   * entirely and nothing is constrained.
   */
  hasResponse: 0 | 1;
  dateRange: readonly [string, string];
}

export const REVIEW_FILTER_SPEC: FilterSpec<ReviewFilters> = {
  status: intEnumQueryValue(ReviewStatusValues),
  rating: intEnumQueryValue([1, 2, 3, 4, 5]),
  isVerifiedPurchase: intEnumQueryValue([0, 1]),
  productId: positiveIntegerQueryValue,
  hasResponse: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ReviewPageQuery = ListQuery<ReviewFilters>;
