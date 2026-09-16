import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { FilterSpec, ListQuery, intEnumQueryValue } from '@shared/utils/list-query';

/**
 * `ProductAnswerController::index` forwards the request's query string into
 * `ProductQuestionFilter`, merging the vendor's own product scope in last so
 * the caller can never widen it. Only `status` is surfaced here — `search`
 * matches on the customer's name/email/phone too, which `ProductQuestionResource`
 * never exposes.
 */
export interface QuestionFilters {
  status: ProductQuestionStatus;
}

export const QUESTION_FILTER_SPEC: FilterSpec<QuestionFilters> = {
  status: intEnumQueryValue([
    ProductQuestionStatus.PENDING,
    ProductQuestionStatus.PUBLISHED,
    ProductQuestionStatus.HIDDEN,
  ]),
};

export type QuestionPageQuery = ListQuery<QuestionFilters>;
