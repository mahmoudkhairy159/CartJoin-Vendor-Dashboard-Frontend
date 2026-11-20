import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { Invoice, ResolvedVendorTotals, vendorTotalsOf } from '../../models/invoice.model';

/**
 * Presentational summary strip, mirroring the admin dashboard's invoice
 * detail, scoped to the vendor's own money: `vendor_totals` (legacy flat
 * `vendor_*` columns as fallback) is the only figure here — the whole-invoice
 * totals the old payload carried are no longer displayed. Money is a DECIMAL
 * string formatted by the shared pipe — never parsed.
 */
@Component({
  selector: 'app-invoice-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, TranslatePipe, StatusChipComponent, MoneyPipe],
  templateUrl: './invoice-detail-summary.component.html',
})
export class InvoiceDetailSummaryComponent {
  readonly record = input.required<Invoice>();
  readonly statusLabels = input.required<Readonly<Record<string | number, string>>>();
  readonly statusTone = input.required<StatusChipVariant>();
  readonly emptyValue = input.required<string>();
  /** Order currency for the money pipe; `null` renders the figures bare. */
  readonly currencyCode = input<string | null>(null);

  readonly vendorTotals = computed<ResolvedVendorTotals | null>(() =>
    vendorTotalsOf(this.record()),
  );
}
