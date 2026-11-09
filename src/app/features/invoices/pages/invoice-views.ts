import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceStatus, InvoiceStatusValues } from '@domain/enums/invoice-status';
import { Invoice, InvoiceItem } from '../models/invoice.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { statusTone } from '@shared/utils/status-tone';

export function invoiceColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Invoice>[] {
  const dash = i18n.instant('invoices.emptyValue');

  return [
    {
      key: 'invoice_number',
      header: i18n.instant('invoices.columns.invoiceNumber'),
      rowLink: true,
      reference: (row) => ({ type: 'invoice', id: row.id }),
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
    // This is the VENDOR'S share, not the invoice grand total — on a
    // multi-vendor invoice the two differ, and the column header says so.
    {
      key: 'vendor_line_subtotal',
      header: i18n.instant('invoices.columns.yourTotal'),
      align: 'end',
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

/**
 * The nested line items shown on the detail page. A complete embedded set,
 * so `app-data-table` renders it with `rows` and no pager.
 *
 * Each line now carries a stable `id` (`Vendor/Invoice/BaseInvoiceResource`
 * emits it), so these rows are no longer tracked positionally — the same SKU
 * appearing twice at different prices is an ordinary case, not a duplicate
 * key.
 */
export function invoiceItemColumns(i18n: I18nService): readonly DataTableColumn<InvoiceItem>[] {
  return [
    { key: 'sku', header: i18n.instant('invoices.details.columns.sku') },
    { key: 'name', header: i18n.instant('invoices.details.columns.name') },
    { key: 'quantity', header: i18n.instant('invoices.details.columns.quantity'), align: 'end' },
    { key: 'unit_price', header: i18n.instant('invoices.details.columns.unitPrice'), align: 'end' },
    { key: 'line_total', header: i18n.instant('invoices.details.columns.lineTotal'), align: 'end' },
  ];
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
    positive: [InvoiceStatus.PAID, InvoiceStatus.CREDITED],
    pending: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PARTIALLY_CREDITED],
    negative: [InvoiceStatus.CANCELLED],
  });
}

export function invoiceStatusLabels(i18n: I18nService): Record<string, string> {
  return Object.fromEntries(
    InvoiceStatusValues.map((value) => [value, i18n.instant(`invoices.statuses.${value}`)]),
  );
}
