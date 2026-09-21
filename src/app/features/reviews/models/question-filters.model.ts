import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * `ProductAnswerController::index` forwards the request's query string into
 * `ProductQuestionFilter`, merging the vendor's own product scope in last so
 * the caller can never widen it. Only `status` is surfaced here — `search`
 * matches on the customer's name/email/phone too, which `ProductQuestionResource`
 * never exposes.
 */
export interface QuestionFilters {
  status: ProductQuestionStatus;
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
  hasAnswer: zeroOrOneQueryValue,
};

export type QuestionPageQuery = ListQuery<QuestionFilters>;
