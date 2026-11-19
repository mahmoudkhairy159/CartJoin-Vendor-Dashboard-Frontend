import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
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
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { CommissionAdjustment } from '../../models/commission.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import {
  COMMISSION_ADJUSTMENT_FILTER_SPEC,
  CommissionAdjustmentFilters,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  adjustmentColumns,
  adjustmentFilters,
  adjustmentTypeLabels,
  adjustmentTypeVariant,
} from '../commission-views';

/**
 * The full manual/system adjustment ledger across every commission this
 * vendor holds.
 *
 * **Read-only** — an adjustment is an immutable ledger entry, and the vendor
 * guard has no write route for it at all (unlike the tenant dashboard's
 * sibling screen, which also hosts the create form under `commission.adjust`).
 *
 * Also embeddable, scoped to one commission, via {@link RELATED_LIST_SCOPE}
 * (`{ orderItemCommissionId }`) — the commission-detail page's own
 * adjustments section provides it so this same component backs both the
 * standalone `commissions/adjustments` route and that embedded section.
 */
@Component({
  selector: 'app-commission-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MoneyPipe,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    EntityLinkComponent,
    FilterBarComponent,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-adjustment-list.component.html',
  styleUrl: './commission-adjustment-list.component.scss',
})
export class CommissionAdjustmentListComponent implements OnInit {
  /** Lets the commission-detail page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = COMMISSION_PERMISSIONS;

  /** The embedded (scoped) presentation hides the toolbar's filter bar and page title. */
  readonly isEmbedded = Boolean(this.relatedScope);

  private list!: ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => adjustmentColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => adjustmentFilters(this.i18n));
  readonly typeLabels = translatedComputed(() => adjustmentTypeLabels(this.i18n));
  readonly typeVariant = adjustmentTypeVariant;

  /** The shared empty-value placeholder, for cells whose reference is null. */
  readonly dash = translatedComputed(() => this.i18n.instant('commissions.emptyValue'));

  isNegative(row: CommissionAdjustment): boolean {
    return this.vendorBalanceEffect(row).startsWith('-');
  }

  /**
   * Per-row, not per-page: an adjustment ledger can mix currencies, so the
   * code comes off the row's own `currency` embed. Null when the embed is
   * absent, in which case `| money` renders the figure without a code rather
   * than guessing one.
   */
  currencyCodeFor(row: CommissionAdjustment): string | null {
    return row.currency?.code ?? null;
  }

  ngOnInit(): void {
    this.list = new ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: COMMISSION_ADJUSTMENT_FILTER_SPEC,
        fetch: (query) => this.api.listAdjustments(query),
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

  vendorBalanceEffect(row: CommissionAdjustment): string {
    const amount = row.amount.trim();
    const reversal =
      row.type === CommissionAdjustmentType.REFUND || row.type === CommissionAdjustmentType.RETURN;
    if (!reversal || !/[1-9]/.test(amount)) return amount;
    return amount.startsWith('-') ? amount.slice(1) : '-' + amount;
  }
}
