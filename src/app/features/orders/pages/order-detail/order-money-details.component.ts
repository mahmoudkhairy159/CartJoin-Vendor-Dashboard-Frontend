import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Order } from '@domain/models/order.model';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { MoneySummaryComponent } from '@shared/components/money-summary/money-summary.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';

/**
 * The totals + tender breakdown of the order detail, mirroring the admin
 * dashboard's `order-money-details`: an invoice-style "Amounts" card building
 * up to the grand total, then a "Payment tender" card showing how the customer
 * settled it (gift card / wallet credit / external balance).
 *
 * Money is DECIMAL(…,2) and arrives as a string; every amount below goes
 * through the shared formatting pipe verbatim. Nothing is added up
 * client-side.
 */
@Component({
  selector: 'app-order-money-details',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DetailSectionComponent, MoneySummaryComponent, MoneyPipe],
  templateUrl: './order-money-details.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderMoneyDetailsComponent {
  readonly record = input.required<Order>();
  /** Order currency for the money pipe; `null` renders the figures bare. */
  readonly currencyCode = input<string | null>(null);
}
