import { MatDialog } from '@angular/material/dialog';

import { SettlementExportDialogComponent } from '@features/settlements/pages/settlement-export-dialog/settlement-export-dialog.component';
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
import { OrderItemCommission } from '../../models/commission.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import { COMMISSION_FILTER_SPEC, CommissionFilters } from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  commissionColumns,
  commissionFilters,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../commission-views';

/**
 * Commissions captured on this vendor's own order lines.
 *
 * Pure read: no create route exists, and there is no dispute mechanism.
 */
@Component({
  selector: 'app-commission-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    TranslatePipe,
    MatButtonModule,
    MoneyPipe,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-list.component.html',
  styleUrl: './commission-list.component.scss',
})
export class CommissionListComponent implements OnInit {
  /** Lets the order-detail page embed this list scoped to one order. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(CommissionsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = COMMISSION_PERMISSIONS;

  private list!: ListPageController<OrderItemCommission, CommissionFilters>;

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

  readonly columns = translatedComputed(() => commissionColumns(this.i18n, this.locale));

  /**
   * Per-row, not per-page: a vendor can sell in more than one currency, so the
   * code comes off the row's own `currency` embed. Null when the embed is
   * absent, in which case `| money` renders the figure without a code rather
   * than guessing one.
   */
  currencyCodeFor(row: OrderItemCommission): string | null {
    return row.currency?.code ?? null;
  }

  readonly filterDefinitions = translatedComputed(() => commissionFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('commissions.emptyValue'));

  readonly statusVariant = commissionStatusVariant;

  /** The embedded (scoped) presentation hides the toolbar's filter bar. */
  readonly isEmbedded = Boolean(this.relatedScope);

  ngOnInit(): void {
    this.list = new ListPageController<OrderItemCommission, CommissionFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: COMMISSION_FILTER_SPEC,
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

  detailLink(row: OrderItemCommission): (string | number)[] {
    return ['/commissions', row.id];
  }

  openExportDialog(): void {
    this.dialog.open(SettlementExportDialogComponent, { data: 'commissions', role: 'dialog' });
  }
}
