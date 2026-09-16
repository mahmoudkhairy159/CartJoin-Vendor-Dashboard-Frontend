import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { FilterSpec, ListQuery, intEnumQueryValue } from '@shared/utils/list-query';

/**
 * Declared for shape-parity with every other feature's filters model and for
 * forward-compatibility if a vendor-scoped question list route ever ships.
 *
 * **Unused today.** No vendor-api route exists to list questions at all (see
 * `models/question.model.ts`), so `pages/question-list` renders a static
 * "not available" state rather than a filterable table — there is nothing to
 * filter.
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
