import { I18nService } from '@core/i18n/i18n.service';
import { ProductQuestionStatus, ProductQuestionStatusValues } from '@domain/enums/product-question-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { statusTone } from '@shared/utils/status-tone';

/**
 * Kept for shape-parity and forward-compatibility with `review-views.ts` —
 * `pages/question-list`/`question-detail` render static states today (no
 * vendor-scoped question read route exists, see `models/question.model.ts`),
 * but the label/tone helpers are written now so nothing needs to change here
 * once a real list/show route ships.
 */
export function questionStatusVariant(status: ProductQuestionStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [ProductQuestionStatus.PUBLISHED],
    pending: [ProductQuestionStatus.PENDING],
    negative: [ProductQuestionStatus.HIDDEN],
  });
}

export function questionStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ProductQuestionStatusValues.map((value) => [value, i18n.instant(`reviews.questionStatuses.${value}`)]),
  );
}
