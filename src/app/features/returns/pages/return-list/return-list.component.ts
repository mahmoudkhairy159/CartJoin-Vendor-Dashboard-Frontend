import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { OrderReturn } from '../../models/return.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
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
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { RETURN_FILTER_SPEC, ReturnFilters } from '../../models/return-filters.model';
import { ReturnsApiService } from '../../services/returns-api.service';
import {
  returnColumns,
  returnFilters,
  returnStatusLabels,
  returnStatusVariant,
} from '../return-views';

/**
 * Returns that touch at least one line this vendor sold.
 *
 * **No create button.** A customer opens a return, not a vendor — there is
 * nothing here to create.
 */
@Component({
  selector: 'app-return-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './return-list.component.html',
  styleUrl: './return-list.component.scss',
})
export class ReturnListComponent implements OnInit {
  /** Lets the order-detail page embed this list scoped to one order. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = RETURN_PERMISSIONS;

  private list!: ListPageController<OrderReturn, ReturnFilters>;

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

  readonly columns = translatedComputed(() => returnColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => returnFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('returns.emptyValue'));

  readonly statusVariant = returnStatusVariant;

  /** The embedded (scoped) presentation hides the toolbar's filter bar. */
  readonly isEmbedded = Boolean(this.relatedScope);

  ngOnInit(): void {
    this.list = new ListPageController<OrderReturn, ReturnFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: RETURN_FILTER_SPEC,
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

  detailLink(row: OrderReturn): (string | number)[] {
    return ['/returns', row.id];
  }
}
