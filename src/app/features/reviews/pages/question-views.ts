import { I18nService } from '@core/i18n/i18n.service';
import { ProductQuestionStatus, ProductQuestionStatusValues } from '@domain/enums/product-question-status';
import { ProductQuestion } from '../models/question.model';
import { reviewProductLabel } from '../models/review.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function questionColumns(i18n: I18nService, locale: string): readonly DataTableColumn<ProductQuestion>[] {
  const dash = i18n.instant('reviews.emptyValue');

  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      cell: (row) => String(row.id),
    },
    {
      key: 'product_id',
      header: i18n.instant('reviews.columns.product'),
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      cell: (row) => reviewProductLabel(row.product_id, row.product),
    },
    { key: 'question', header: i18n.instant('reviews.questions.columns.question') },
    { key: 'status', header: i18n.instant('reviews.columns.status') },
    // The vendor's own job state. Rendered as a chip by the list component.
    { key: 'has_answer', header: i18n.instant('reviews.questions.columns.answered') },
    {
      key: 'created_at',
      header: i18n.instant('reviews.questions.columns.askedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function questionFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('reviews.filters.status'),
      options: ProductQuestionStatusValues.map((value) => ({
        label: i18n.instant(`reviews.questionStatuses.${value}`),
        value,
      })),
    },
    {
      // Server-side (`ProductQuestionFilter::hasAnswer`), so "awaiting answer"
      // means across the whole result set, not just the page on screen.
      key: 'hasAnswer',
      label: i18n.instant('reviews.questions.filters.answered'),
      options: [
        { label: i18n.instant('reviews.questions.filters.answeredOnly'), value: 1 },
        { label: i18n.instant('reviews.questions.filters.awaitingAnswerOnly'), value: 0 },
      ],
    },
  ];
}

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
