import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';

import { ToastService } from '@core/notifications/toast.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { VendorPayment } from '@domain/models/payment.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
// The embedded `orders[]` rows render with the Orders feature's own chip maps
// rather than a second transcription of the same generated enums (CLAUDE.md
// rule 7) — the label maps come from its pages util, the tone pins from its
// feature-root display util.
import {
  orderStatusLabels as buildOrderStatusLabels,
  shippingStatusLabels as buildOrderShippingStatusLabels,
} from '@features/orders/pages/order-views';
import {
  orderStatusVariant as resolveOrderStatusVariant,
  paymentRowStatusVariant,
} from '@features/orders/order-display.util';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { createDetailPage } from '@shared/utils/detail-page';
import {
  invoiceSeriesLabels,
  invoiceStatusLabels,
  invoiceStatusVariant,
} from '../../invoice-display.util';
import {
  InvoiceBuyer,
  InvoiceDetail,
  InvoiceDetailItem,
  InvoiceVendorOrder,
} from '../../models/invoice.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { InvoiceDetailSummaryComponent } from './invoice-detail-summary.component';

/** One flattened `buyer{}` / `issuer_snapshot` key-value row. */
export interface InvoiceSnapshotEntry {
  key: string;
  value: string;
}

/**
 * Read-only invoice detail, laid out like the admin dashboard's invoice page:
 * hero header with the status chip and Print/Download actions, a summary
 * strip, then a tabbed card — overview (references & dates, the Bill from /
 * Bill to parties block, Lines + Orders accordions), items, orders, snapshots
 * and payments.
 *
 * Every tab renders from the **one** show response this page already holds —
 * `items`, `orders` and `payments` are complete embedded collections, not
 * partial API pages.
 *
 * **Read-only by contract.** The vendor route file has exactly two GET
 * routes — no cancel, no PDF render. The header actions drive the browser's
 * own print pipeline over the shared `@media print` stylesheet, and
 * `pdf_ready` renders as an informational badge, never a link.
 *
 * **PII-redacted (REQ-078-013).** The buyer appears as a name + postal
 * address only — no email, no phone; the raw `billing_snapshot` never reaches
 * this surface, so the "Bill to" side is built from the resource's redacted
 * `buyer{}` block. `issuer_snapshot` is the vendor's own tenant entity, so it
 * renders in full.
 */
@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    MoneyPipe,
    MatExpansionModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    InfoCardComponent,
    StatusChipComponent,
    RelativeDateComponent,
    DataTableCellDirective,
    DataTableComponent,
    InvoiceDetailSummaryComponent,
  ],
  templateUrl: './invoice-detail.component.html',
  styleUrl: './invoice-detail.component.scss',
})
export class InvoiceDetailComponent {
  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  private readonly detail = createDetailPage<InvoiceDetail>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly seriesLabels = translatedComputed(() => invoiceSeriesLabels(this.i18n));
  /**
   * The embedded `orders[]` projection carries the **Orders** module's enums,
   * so its chips reuse the Orders feature's generated label maps rather than a
   * second transcription (CLAUDE.md rule 7).
   */
  readonly orderStatusLabels = translatedComputed(() => buildOrderStatusLabels(this.i18n));
  readonly orderShippingStatusLabels = translatedComputed(() =>
    buildOrderShippingStatusLabels(this.i18n),
  );
  /** Labels for a payment row's own status (`payments.status.*`). */
  readonly paymentRowLabels = translatedComputed<Record<string, string>>(() => ({
    [PaymentPaymentStatus.PENDING]: this.i18n.instant('payments.status.pending'),
    [PaymentPaymentStatus.AWAITING_CONFIRMATION]: this.i18n.instant(
      'payments.status.awaitingConfirmation',
    ),
    [PaymentPaymentStatus.PENDING_APPROVAL]: this.i18n.instant('payments.status.pendingApproval'),
    [PaymentPaymentStatus.PAID]: this.i18n.instant('payments.status.paid'),
    [PaymentPaymentStatus.FAILED]: this.i18n.instant('payments.status.failed'),
    [PaymentPaymentStatus.REFUNDED]: this.i18n.instant('payments.status.refunded'),
    [PaymentPaymentStatus.PARTIAL_REFUND]: this.i18n.instant('payments.status.partialRefund'),
  }));
  /** Gateway provider display names (`payments.provider.*`). */
  readonly providerLabels = translatedComputed<Record<string, string>>(() => ({
    [PaymentGatewayProvider.COD]: this.i18n.instant('payments.provider.cod'),
    [PaymentGatewayProvider.BANK_TRANSFER]: this.i18n.instant('payments.provider.bankTransfer'),
    [PaymentGatewayProvider.PAYMOB]: this.i18n.instant('payments.provider.paymob'),
    [PaymentGatewayProvider.SYSTEM_CREDIT]: this.i18n.instant('payments.provider.systemCredit'),
  }));

  readonly statusVariant = invoiceStatusVariant;
  readonly orderStatusVariant = resolveOrderStatusVariant;
  readonly paymentRowVariant = paymentRowStatusVariant;

  readonly items = computed<readonly InvoiceDetailItem[]>(() => this.record()?.items ?? []);
  readonly orders = computed<readonly InvoiceVendorOrder[]>(() => this.record()?.orders ?? []);
  readonly payments = computed<readonly VendorPayment[]>(() => this.record()?.payments ?? []);

  /**
   * The order's currency code for display, or `null` when the relation was
   * not eager-loaded — `money` then formats the figure without a code rather
   * than guessing one.
   */
  readonly currencyCode = computed(() => this.record()?.currency?.code ?? null);

  readonly title = computed(() => {
    const current = this.record();
    return current ? current.invoice_number || `#${current.id}` : '';
  });

  /** The buyer — the vendor's customer — leads as the subtitle. */
  readonly subtitle = computed(() => this.record()?.buyer.name ?? this.emptyValue());

  /** Embedded line items — a complete set, rendered through the shared table. */
  readonly itemColumns = translatedComputed<readonly DataTableColumn<InvoiceDetailItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      // product_id is a snapshot reference that may point at a deleted row;
      // the SKU text is preserved either way, and the row link degrades to
      // plain text when the product is gone or the vendor lacks the show key.
      key: 'sku',
      header: this.i18n.instant('invoices.details.columns.sku'),
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      rowLink: true,
    },
    { key: 'name', header: this.i18n.instant('invoices.details.columns.name') },
    { key: 'quantity', header: this.i18n.instant('invoices.details.columns.quantity'), align: 'end' },
    { key: 'unit_price', header: this.i18n.instant('invoices.details.columns.unitPrice'), align: 'end' },
    { key: 'discount_amount', header: this.i18n.instant('invoices.details.items.discount'), align: 'end' },
    { key: 'tax_amount', header: this.i18n.instant('invoices.details.items.tax'), align: 'end' },
    { key: 'line_total', header: this.i18n.instant('invoices.details.columns.lineTotal'), align: 'end' },
  ]);

  readonly orderColumns = translatedComputed<readonly DataTableColumn<InvoiceVendorOrder>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'order_number',
      header: this.i18n.instant('invoices.details.orders.orderNumber'),
      reference: (row) => ({ type: 'order' as const, id: row.id }),
      rowLink: true,
    },
    { key: 'status', header: this.i18n.instant('invoices.details.orders.status') },
    { key: 'shipping_status', header: this.i18n.instant('invoices.details.orders.shippingStatus') },
    { key: 'subtotal', header: this.i18n.instant('invoices.details.orders.subtotal'), align: 'end' },
    { key: 'tax_total', header: this.i18n.instant('invoices.details.orders.tax'), align: 'end' },
    {
      key: 'shipping_total',
      header: this.i18n.instant('invoices.details.orders.shipping'),
      align: 'end',
    },
    {
      key: 'grand_total',
      header: this.i18n.instant('invoices.details.orders.grandTotal'),
      align: 'end',
    },
  ]);

  /** Embedded money trail — gateway transaction identifiers stay redacted server-side. */
  readonly paymentColumns = translatedComputed<readonly DataTableColumn<VendorPayment>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'provider',
      header: this.i18n.instant('payments.columns.provider'),
      cell: (payment) => this.providerLabel(payment.provider),
    },
    { key: 'amount', header: this.i18n.instant('payments.columns.amount'), align: 'end' },
    { key: 'status', header: this.i18n.instant('payments.columns.status') },
    {
      key: 'refunded_amount',
      header: this.i18n.instant('payments.columns.refundedAmount'),
      align: 'end',
    },
    { key: 'paid_at', header: this.i18n.instant('payments.columns.paidAt'), align: 'end' },
  ]);

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'invoices.details.itemsSection',
      icon: 'ri-list-check-2',
      count: this.items().length,
    },
    {
      id: 'orders',
      labelKey: 'invoices.details.orders.title',
      icon: 'ri-shopping-bag-line',
      count: this.orders().length,
    },
    {
      id: 'snapshots',
      labelKey: 'invoices.details.tabs.snapshots',
      icon: 'ri-camera-lens-line',
    },
    {
      id: 'payments',
      labelKey: 'payments.title',
      icon: 'ri-bank-card-line',
      count: this.payments().length,
    },
  ]);

  /**
   * Print: the browser's own print pipeline over a dedicated `@media print`
   * stylesheet that hides the dashboard chrome and lays the invoice out as a
   * single A4 page. No server render exists on this guard (no `/pdf` route),
   * and `window.print()` needs no new contract.
   */
  printInvoice(): void {
    window.print();
  }

  /**
   * Download = print-to-PDF: `window.print()` with guidance, since browsers
   * expose "Save as PDF" as a destination in the same dialog. The vendor-api
   * has no invoice render route to fetch instead.
   */
  downloadInvoice(): void {
    this.toast.info('invoices.pdf.printToPdf');
    window.print();
  }

  backToList(): void {
    void this.router.navigate(['/invoices']);
  }

  /** Provider display name for the embedded payments tab. */
  providerLabel(provider: string | null): string {
    return provider ? (this.providerLabels()[provider] ?? provider) : this.emptyValue();
  }

  currencyName(current: InvoiceDetail): string {
    return (
      current.currency?.name?.trim() ||
      (current.currency_id ? `#${current.currency_id}` : this.emptyValue())
    );
  }

  seriesLabel(current: InvoiceDetail): string {
    return current.series
      ? (this.seriesLabels()[current.series] ?? current.series)
      : this.emptyValue();
  }

  /**
   * Amount still owed on the umbrella invoice. No `amount_paid` exists on the
   * wire, so the available signal is binary: `paid_at` set / status `paid`
   * means fully settled, anything else is the full invoice total outstanding
   * — an all-vendors figure, and the label says so. The DECIMAL string is
   * echoed verbatim — never arithmetic.
   */
  dueAmount(current: InvoiceDetail): string {
    return current.paid_at || current.status === InvoiceStatus.PAID
      ? zeroOf(current.invoice_grand_total)
      : current.invoice_grand_total;
  }

  /** A raw snapshot field by key; `null` when absent or blank. */
  snapshotField(snapshot: Record<string, unknown> | null | undefined, key: string): string | null {
    const value = snapshot?.[key];
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return typeof value === 'string' ? value : String(value);
  }

  issuerSnapshotValue(key: string): string | null {
    return this.snapshotField(this.record()?.issuer_snapshot, key);
  }

  /**
   * Issuer contact lines for the "Bill from" card — email, then phone. The
   * issuer is this vendor's own tenant entity (not buyer data), so its
   * contact details render in full. Tax-ID/address render separately in the
   * template.
   */
  readonly issuerParty = computed<readonly { key: string; value: string }[]>(() => {
    const lines: { key: string; value: string }[] = [];
    for (const key of ['email', 'phone'] as const) {
      const value = this.issuerSnapshotValue(key);
      if (value) {
        lines.push({ key, value });
      }
    }
    return lines;
  });

  /** Buyer contact lines for the "Bill to" card — name + postal address only. */
  readonly buyerParty = computed<readonly { key: string; value: string }[]>(() => {
    const buyer = this.record()?.buyer;
    if (!buyer) {
      return [];
    }
    const lines: { key: string; value: string }[] = [];
    for (const key of [
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'country',
      'postal_code',
    ] as const satisfies readonly (keyof InvoiceBuyer)[]) {
      const value = buyer[key];
      if (value) {
        lines.push({ key, value });
      }
    }
    return lines;
  });

  /** The postal address joined the way an envelope reads, city line compacted. */
  readonly buyerAddressLines = computed<readonly string[]>(() => {
    const buyer = this.record()?.buyer;
    if (!buyer) {
      return [];
    }
    const lines: string[] = [];
    for (const key of ['address_line_1', 'address_line_2'] as const) {
      const value = buyer[key];
      if (value) {
        lines.push(value);
      }
    }
    const cityLine = [buyer.postal_code, buyer.city].filter(Boolean).join(' ');
    const locality = [cityLine, buyer.state].filter(Boolean).join(', ');
    if (locality) {
      lines.push(locality);
    }
    if (buyer.country) {
      lines.push(buyer.country);
    }
    return lines;
  });

  readonly billingSnapshot = computed<readonly InvoiceSnapshotEntry[]>(() =>
    this.buyerEntries(this.record()?.buyer),
  );
  readonly issuerSnapshot = computed<readonly InvoiceSnapshotEntry[]>(() =>
    this.snapshotEntries(this.record()?.issuer_snapshot),
  );

  orderShippingStatusLabel(order: InvoiceVendorOrder): string {
    if (order.shipping_status === null || order.shipping_status === undefined) {
      return this.emptyValue();
    }
    return this.orderShippingStatusLabels()[order.shipping_status] ?? String(order.shipping_status);
  }

  /**
   * The embedded order row carries the Orders module's int enum value; the
   * shared variant mapper is typed over the generated union, so the numeric
   * wire value narrows here at the boundary (same cast the backend's
   * int-backed enums force everywhere).
   */
  orderRowVariant(status: number | null): StatusChipVariant {
    return resolveOrderStatusVariant((status ?? null) as never);
  }

  emptyValue(): string {
    return this.i18n.instant('invoices.emptyValue');
  }

  /**
   * The redacted `buyer{}` block flattened into generic key/value rows for the
   * snapshots tab — exactly the fields the resource exposes, nothing invented.
   */
  private buyerEntries(buyer: InvoiceBuyer | undefined): readonly InvoiceSnapshotEntry[] {
    if (!buyer) {
      return [];
    }
    const entries: InvoiceSnapshotEntry[] = [];
    for (const key of ['name', 'address_line_1', 'address_line_2', 'city', 'state', 'country', 'postal_code'] as const) {
      const value = buyer[key];
      if (value !== null && value !== '') {
        entries.push({ key, value });
      }
    }
    return entries;
  }

  /**
   * `issuer_snapshot` is free-form JSON frozen at issuance; the backend never
   * promised a shape, so it is flattened **one level** into generic key/value
   * rows. Nested objects and arrays are shown as their JSON text rather than
   * being invented into a field list.
   */
  private snapshotEntries(
    snapshot: Record<string, unknown> | null | undefined,
  ): readonly InvoiceSnapshotEntry[] {
    if (!snapshot || typeof snapshot !== 'object') {
      return [];
    }
    return Object.entries(snapshot).map(([key, value]) => ({
      key,
      value: this.snapshotValue(value),
    }));
  }

  private snapshotValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return this.emptyValue();
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return this.emptyValue();
    }
  }
}

/** `DECIMAL(x,2)` string → zeroed string of the same scale (`0.00`). */
function zeroOf(value: string): string {
  const dot = value.indexOf('.');
  return dot === -1 ? '0' : `0.${'0'.repeat(value.length - dot - 1)}`;
}
