import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `ProductAnswerController::index` forwards the request's query string into
 * `ProductQuestionFilter`, merging the vendor's own product scope in last so
 * the caller can never widen it. Only `status` is surfaced in the filter bar —
 * `search` matches on the customer's name/email/phone too, which
 * `ProductQuestionResource` never exposes.
 */
export interface QuestionFilters {
  status: ProductQuestionStatus;
  /**
   * `ProductQuestionFilter::productId()`
   * (`Modules/Review/App/Filters/ProductQuestionFilter.php:42`) — plain
   * `product_id` equality, applied **server-side**.
   *
   * It reaches the query on this guard today:
   * `ProductAnswerController::index` forwards `$request->query()` whole into
   * `ReviewService::listQuestionsForVendor` →
   * `ProductQuestionRepository::listForVendor`, which calls
   * `whereOwnedByVendor($vendorId, $tenantId)` **first** and only then
   * `->filter($filters)`. So `productId` can only narrow inside the vendor's
   * own scope; it can never widen or escape it.
   *
   * No filter-bar control: it is a relationship scope key supplied by a
   * product detail page through `RELATED_LIST_SCOPE`, not a hand-picked filter.
   *
   * ⚠️ An unsupported backend would silently **ignore** the parameter and the
   * "questions about this product" view would quietly become the vendor's
   * entire Q&A queue. Treat the filter's existence as load-bearing.
   */
  productId: number;
  /**
   * `ProductQuestionFilter::hasAnswer` — splits the queue into "answered" (1)
   * and "awaiting answer" (0).
   *
   * Unlike a review reply this is not restricted by responder type: a question
   * the tenant answered "as the store" counts as answered. Omit the filter
   * entirely and nothing is constrained.
   */
  hasAnswer: 0 | 1;
}

export const QUESTION_FILTER_SPEC: FilterSpec<QuestionFilters> = {
  status: intEnumQueryValue([
    ProductQuestionStatus.PENDING,
    ProductQuestionStatus.PUBLISHED,
    ProductQuestionStatus.HIDDEN,
  ]),
  productId: positiveIntegerQueryValue,
  hasAnswer: zeroOrOneQueryValue,
};

export type QuestionPageQuery = ListQuery<QuestionFilters>;
