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
import { Order } from '@domain/models/order.model';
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
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { ORDER_FILTER_SPEC, OrderFilters } from '../../models/order-filters.model';
import { ORDER_PAGE_SIZE, OrdersApiService } from '../../services/orders-api.service';
import { orderColumns, orderFilters, orderStatusLabels, orderStatusVariant } from '../order-views';

/**
 * Orders that contain at least one item this vendor sold.
 *
 * **No create button.** A customer places an order, not a vendor — there is
 * nothing here to create.
 *
 * **No page-size selector either** — the backend hardcodes 15 and ignores
 * `per_page`, so a selector would be a control that silently does nothing.
 */
@Component({
  selector: 'app-order-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './order-list.component.html',
  styleUrl: './order-list.component.scss',
})
export class OrderListComponent implements OnInit {
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly pageSize = ORDER_PAGE_SIZE;

  private list!: ListPageController<Order, OrderFilters>;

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

  readonly columns = translatedComputed(() => orderColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => orderFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('orders.emptyValue'));

  readonly statusVariant = orderStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<Order, OrderFilters>(
      {
        filters: ORDER_FILTER_SPEC,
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

  detailLink(row: Order): (string | number)[] {
    return ['/orders', row.id];
  }
}
