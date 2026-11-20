import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import { Invoice, vendorTotalsOf } from '../models/invoice.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function invoiceColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Invoice>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'invoice_number',
      header: i18n.instant('invoices.columns.invoiceNumber'),
      rowLink: true,
      reference: (row) => ({ type: 'invoice', id: row.id }),
      // Numbered at issuance — a DRAFT row has none and shows the dash.
      cell: (row) => row.invoice_number ?? dash,
    },
    { key: 'status', header: i18n.instant('invoices.columns.status') },
    {
      key: 'buyer',
      header: i18n.instant('invoices.columns.buyer'),
      cell: (row) => row.buyer.name ?? dash,
    },
    {
      key: 'issued_at',
      header: i18n.instant('invoices.columns.issuedAt'),
      cell: (row) => formatBackendUtcDateTime(row.issued_at, locale, 'medium', dash),
    },
    // Rendered by a cell template so the figure carries its currency code.
    // The VENDOR'S own payable total (`vendor_totals.grand_total`, legacy
    // `vendor_line_subtotal` as fallback) — not any whole-invoice figure,
    // which the payload no longer carries.
    {
      key: 'vendor_total',
      header: i18n.instant('invoices.columns.yourTotal'),
      align: 'end',
      cell: (row) => vendorTotalsOf(row)?.grand_total ?? dash,
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/** The row's vendor total, resolved through `vendor_totals` or the legacy columns. */
export function invoiceRowTotal(row: Invoice): string | null {
  return vendorTotalsOf(row)?.grand_total ?? null;
}

export function invoiceFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('invoices.filters.status'),
      options: InvoiceStatusValues.map((value) => ({
        label: i18n.instant(`invoices.statuses.${value}`),
        value,
      })),
    },
  ];
}

/**
 * `Modules/Invoice/App/Enums/InvoiceStatus.php` — draft/issued/partially_paid
 * are the "in progress" bucket, paid/credited read as settled-positive
 * outcomes (a credit note is the deliberate correct resolution of a refund,
 * not a failure), cancelled is the sole negative terminal state.
 */
export function invoiceStatusVariant(status: InvoiceStatus): StatusChipVariant {
  return statusTone(status, {
    positive: [InvoiceStatus.PAID],
    pending: [InvoiceStatus.PARTIALLY_PAID],
    neutral: [InvoiceStatus.ISSUED],
    inactive: [InvoiceStatus.DRAFT, InvoiceStatus.CREDITED, InvoiceStatus.PARTIALLY_CREDITED],
    negative: [InvoiceStatus.CANCELLED],
  });
}

export function invoiceStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    InvoiceStatusValues.map((value) => [value, i18n.instant(`invoices.statuses.${value}`)]),
  );
}
