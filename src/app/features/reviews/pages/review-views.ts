import { I18nService } from '@core/i18n/i18n.service';
import { ReviewStatus, ReviewStatusValues } from '@domain/enums/review-status';
import { Review } from '../models/review.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function reviewColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Review>[] {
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
      // The eager-loaded product name, falling back to the bare id when the
      // embed is absent (the resource gates it with whenLoaded).
      cell: (row) => row.product?.name ?? `#${row.product_id}`,
    },
    { key: 'rating', header: i18n.instant('reviews.columns.rating') },
    { key: 'title', header: i18n.instant('reviews.columns.title') },
    { key: 'status', header: i18n.instant('reviews.columns.status') },
    // The vendor's own job state. Rendered as a chip by the list component.
    { key: 'has_vendor_response', header: i18n.instant('reviews.columns.replied') },
    { key: 'is_verified_purchase', header: i18n.instant('reviews.columns.verified') },
    {
      key: 'created_at',
      header: i18n.instant('reviews.columns.submittedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function reviewFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('reviews.filters.status'),
      options: ReviewStatusValues.map((value) => ({
        label: i18n.instant(`reviews.statuses.${value}`),
        value,
      })),
    },
    {
      key: 'rating',
      label: i18n.instant('reviews.filters.rating'),
      options: [1, 2, 3, 4, 5].map((value) => ({
        label: i18n.instant('reviews.filters.ratingValue', { rating: value }),
        value,
      })),
    },
    {
      key: 'isVerifiedPurchase',
      label: i18n.instant('reviews.filters.verified'),
      options: [
        { label: i18n.instant('reviews.filters.verifiedOnly'), value: 1 },
        { label: i18n.instant('reviews.filters.unverifiedOnly'), value: 0 },
      ],
    },
    {
      // Server-side (`ReviewFilter::hasResponse`), so "awaiting reply" means
      // across the whole result set, not just the page on screen.
      key: 'hasResponse',
      label: i18n.instant('reviews.filters.replied'),
      options: [
        { label: i18n.instant('reviews.filters.repliedOnly'), value: 1 },
        { label: i18n.instant('reviews.filters.awaitingReplyOnly'), value: 0 },
      ],
    },
  ];
}

/**
 * Colour follows outcome, not sequence: `approved` reads positive (visible on
 * the storefront), `rejected`/`hidden` read negative (never visible),
 * `pending` reads as still-moving. A vendor reply never changes this — only
 * the Tenant Admin's moderation does.
 */
export function reviewStatusVariant(status: ReviewStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [ReviewStatus.APPROVED],
    pending: [ReviewStatus.PENDING],
    negative: [ReviewStatus.REJECTED, ReviewStatus.HIDDEN],
  });
}

export function reviewStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    ReviewStatusValues.map((value) => [value, i18n.instant(`reviews.statuses.${value}`)]),
  );
}
