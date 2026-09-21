import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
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
 * `productId`/`userId`/`tenantId` also exist on the backend filter but are
 * not surfaced here — the vendor's own scope already narrows to their
 * products, and there is no product picker on this list.
 */
export interface ReviewFilters {
  status: ReviewStatus;
  rating: number;
  isVerifiedPurchase: 0 | 1;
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
  hasResponse: zeroOrOneQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type ReviewPageQuery = ListQuery<ReviewFilters>;
