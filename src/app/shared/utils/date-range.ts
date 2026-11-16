import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

/** Compact local calendar dates; retain both years across a year boundary. */
export function formatBackendUtcDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  locale: string,
  emptyStart = '—',
  emptyEnd = '—',
): string {
  const startYear = formatBackendUtcDateTime(start, locale, 'y', '');
  const endYear = formatBackendUtcDateTime(end, locale, 'y', '');
  const startFormat = startYear && startYear === endYear ? 'd MMM' : 'd MMM y';
  return `${formatBackendUtcDateTime(start, locale, startFormat, emptyStart)} – ${formatBackendUtcDateTime(end, locale, 'd MMM y', emptyEnd)}`;
}
