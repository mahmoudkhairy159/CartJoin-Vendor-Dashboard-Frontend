import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { Invoice } from '../../models/invoice.model';
import { invoiceStatusLabels, invoiceStatusVariant } from '../invoice-views';

export interface InvoiceDetailsDialogData {
  invoice: Invoice;
}

/**
 * Read-only view of one invoice's nested data — buyer address and line
 * items. Opened from a row action on the list, standing in for a detail
 * page: `GET /invoices` is the only route the vendor-api guard exposes, so
 * there is nothing to route a `:id` detail page to.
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
  readonly statusVariant = invoiceStatusVariant(this.invoice.status);
  readonly statusLabels = computed(() => invoiceStatusLabels(this.i18n));

  readonly issuedAt = computed(() =>
    formatBackendUtcDateTime(
      this.invoice.issued_at,
      this.locale,
      'medium',
      this.i18n.instant('invoices.emptyValue'),
    ),
  );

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
