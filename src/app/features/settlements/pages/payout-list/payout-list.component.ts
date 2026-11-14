import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import { Payout } from '../../models/payout.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { PAYOUT_PERMISSIONS } from '../../settlements.permissions';
import { PAYOUT_FILTER_SPEC, PayoutFilters } from '../../models/payout-filters.model';
import { PayoutsApiService } from '../../services/payouts-api.service';
import {
  payoutColumns,
  payoutFilters,
  payoutStatusLabels,
  payoutStatusVariant,
} from '../payout-views';

/**
 * Payouts this vendor has been issued. Pure read: no create button, no write
 * route exists at all on this guard.
 */
@Component({
  selector: 'app-payout-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    TranslatePipe,
    MatButtonModule,
    MoneyPipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-list.component.html',
  styleUrl: './payout-list.component.scss',
})
export class PayoutListComponent implements OnInit {
  private readonly api = inject(PayoutsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = PAYOUT_PERMISSIONS;

  private list!: ListPageController<Payout, PayoutFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => payoutColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => payoutFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));

  readonly statusVariant = payoutStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Payout, PayoutFilters>(
      {
        filters: PAYOUT_FILTER_SPEC,
        fetch: (query) => this.api.list(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: Payout): (string | number)[] {
    return ['/payouts', row.id];
  }
}
