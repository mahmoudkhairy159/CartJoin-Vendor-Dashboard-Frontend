import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { Invoice } from '../../models/invoice.model';
import { invoiceItemColumns, invoiceStatusLabels, invoiceStatusVariant } from '../invoice-views';

export interface InvoiceDetailsDialogData {
  invoice: Invoice;
}

/**
 * Read-only view of one invoice — totals, buyer address, line items, and a
 * link to this vendor's own order on the invoice.
 *
 * It renders the list row it is handed and issues no request of its own.
 * `GET /invoices/{id}` now exists (`InvoicesApiService.show`) and returns
 * strictly more: per-line tax/discount breakdown and the child order object.
 * Promoting this dialog to a routed `/invoices/:id` page is a deliberate
 * follow-up, not part of this pass — it needs its own route, guard,
 * breadcrumb, loading/error states and specs, and the dialog covers the
 * fields a vendor reads today.
 */
@Component({
  selector: 'app-invoice-details-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MoneyPipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './invoice-details-dialog.component.html',
  styleUrl: './invoice-details-dialog.component.scss',
})
export class InvoiceDetailsDialogComponent {
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialogRef = inject(MatDialogRef<InvoiceDetailsDialogComponent>);
  readonly data = inject<InvoiceDetailsDialogData>(MAT_DIALOG_DATA);

  readonly invoice = this.data.invoice;

  readonly itemColumns = translatedComputed(() => invoiceItemColumns(this.i18n));
  readonly statusVariant = invoiceStatusVariant(this.invoice.status);
  readonly statusLabels = computed(() => invoiceStatusLabels(this.i18n));

  readonly issuedAt = computed(() => this.formatDate(this.invoice.issued_at));
  readonly dueAt = computed(() =>
    this.invoice.due_at ? this.formatDate(this.invoice.due_at) : null,
  );
  readonly paidAt = computed(() =>
    this.invoice.paid_at ? this.formatDate(this.invoice.paid_at) : null,
  );

  /**
   * The invoice's currency code, or `null` when the relation was not eager
   * loaded — `money` then formats the figure without a code rather than
   * guessing one. Same contract as `order-detail`'s `currencyCode()`.
   */
  readonly currencyCode = computed(() => this.invoice.currency?.code ?? null);

  private formatDate(value: string | null): string {
    return formatBackendUtcDateTime(
      value,
      this.locale,
      'medium',
      this.i18n.instant('invoices.emptyValue'),
    );
  }

  readonly buyerRegionLine = computed(() =>
    [
      this.invoice.buyer.city,
      this.invoice.buyer.state,
      this.invoice.buyer.postal_code,
      this.invoice.buyer.country,
    ]
      .filter((part): part is string => !!part)
      .join(', '),
  );

  close(): void {
    this.dialogRef.close();
  }
}
