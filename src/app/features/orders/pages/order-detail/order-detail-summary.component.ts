import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { Order } from '@domain/models/order.model';

/**
 * Presentational summary strip, mirroring the admin dashboard's order detail:
 * the vendor's headline figure (their own share, not the buyer's grand total),
 * the unit count and the refunded amount. All values are supplied by the
 * existing detail view model; money is a DECIMAL string formatted by the
 * shared pipe — never parsed.
 */
@Component({
  selector: 'app-order-detail-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SummaryStripComponent, MoneyPipe, TranslatePipe],
  templateUrl: './order-detail-summary.component.html',
})
export class OrderDetailSummaryComponent {
  readonly record = input.required<Order>();
  readonly unitCount = input.required<number | null>();
  readonly emptyValue = input.required<string>();
  /** Order currency for the money pipe; `null` renders the figures bare. */
  readonly currencyCode = input<string | null>(null);
}
