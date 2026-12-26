import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/** Search matches question text and product details. Customer contact fields stay private. */
export interface QuestionFilters {
  status: ProductQuestionStatus;
  /** Parent scope supplied by the related list. The server checks ownership. */
  productId: number;
  /** A reply from the store also counts as an answer. */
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
