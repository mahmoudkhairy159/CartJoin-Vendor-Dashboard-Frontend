import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip maps for the INVOICE DETAIL page, mirroring the admin dashboard's
 * `invoice-display.util.ts` so an invoice reads identically on both
 * dashboards. Real en/ar copy lives in the `invoices.statuses.*` /
 * `invoices.series.*` i18n keys — the backend's `status_label` is a
 * translation key, never rendered.
 *
 * The invoices LIST keeps its own action-oriented tones
 * (`pages/invoice-views.ts`) — this mapping is scoped to the detail redesign.
 */
export function invoiceStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [InvoiceStatus.DRAFT]: i18n.instant('invoices.statuses.1'),
    [InvoiceStatus.ISSUED]: i18n.instant('invoices.statuses.2'),
    [InvoiceStatus.PAID]: i18n.instant('invoices.statuses.3'),
    [InvoiceStatus.PARTIALLY_PAID]: i18n.instant('invoices.statuses.4'),
    [InvoiceStatus.CANCELLED]: i18n.instant('invoices.statuses.5'),
    [InvoiceStatus.CREDITED]: i18n.instant('invoices.statuses.6'),
    [InvoiceStatus.PARTIALLY_CREDITED]: i18n.instant('invoices.statuses.7'),
  };
}

export function invoiceSeriesLabels(i18n: I18nService): Readonly<Record<string, string>> {
  return {
    standard: i18n.instant('invoices.series.standard'),
    credit_note: i18n.instant('invoices.series.creditNote'),
    proforma: i18n.instant('invoices.series.proforma'),
  };
}

/** Settled credits and drafts are neutral; unpaid balances need attention. */
export function invoiceStatusVariant(status: InvoiceStatus | null | undefined): StatusChipVariant {
  switch (status) {
    case InvoiceStatus.DRAFT:
      return 'muted';
    case InvoiceStatus.ISSUED:
      return 'neutral';
    case InvoiceStatus.PARTIALLY_PAID:
      return 'warning';
    case InvoiceStatus.PAID:
      return 'success';
    case InvoiceStatus.CANCELLED:
      return 'danger';
    case InvoiceStatus.CREDITED:
      return 'muted';
    case InvoiceStatus.PARTIALLY_CREDITED:
      return 'muted';
    default:
      return 'neutral';
  }
}
