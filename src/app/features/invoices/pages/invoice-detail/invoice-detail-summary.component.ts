import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { Invoice } from '../../models/invoice.model';

/**
 * Presentational summary strip, mirroring the admin dashboard's invoice
 * detail, with the vendor's two-scope honesty: the vendor's own share leads,
 * and the whole-umbrella total is present but explicitly all-vendors labelled.
 * All values are supplied by the existing detail view model; money is a
 * DECIMAL string formatted by the shared pipe — never parsed.
 */
@Component({
  selector: 'app-invoice-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RelativeDateComponent, SummaryStripComponent, TranslatePipe, StatusChipComponent, MoneyPipe],
  templateUrl: './invoice-detail-summary.component.html',
})
export class InvoiceDetailSummaryComponent {
  readonly record = input.required<Invoice>();
  readonly statusLabels = input.required<Readonly<Record<string | number, string>>>();
  readonly statusTone = input.required<StatusChipVariant>();
  readonly emptyValue = input.required<string>();
  /** Order currency for the money pipe; `null` renders the figures bare. */
  readonly currencyCode = input<string | null>(null);
}
