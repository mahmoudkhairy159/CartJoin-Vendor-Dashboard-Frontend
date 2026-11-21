import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { InventoryBalance } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { INVENTORY_FILTER_SPEC, InventoryFilters } from '../../models/inventory-filters.model';
import {
  INVENTORY_BALANCE_PAGE_SIZE,
  InventoryApiService,
} from '../../services/inventory-api.service';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import {
  inventoryBalanceColumns,
  inventoryBalanceFilters,
  inventoryLowStockLabels,
  inventoryLowStockValue,
  inventoryLowStockVariant,
} from '../inventory-views';

/**
 * The vendor's own stock, one row per variant/location pair. Read-only —
 * every change to a balance happens by posting an adjustment, offered here
 * only as a link to `/inventory/adjust` (this list has no inline edit).
 *
 * Also embeddable, scoped to one product, via {@link RELATED_LIST_SCOPE}
 * (`{ productId }`) — the product-detail page's Inventory tab provides it, so
 * this same component backs both the standalone `/inventory` route and that
 * tab. The scope goes in as `fixedFilters`, which are re-applied over the URL
 * query on every request, so a hand-written `?productId=` cannot widen it.
 */
@Component({
  selector: 'app-inventory-balance-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './inventory-balance-list.component.html',
  styleUrl: './inventory-balance-list.component.scss',
})
export class InventoryBalanceListComponent implements OnInit {
  /** Lets a product-detail page embed this list scoped to itself. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(InventoryApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  readonly permissionsMap = INVENTORY_PERMISSIONS;
  readonly pageSize = INVENTORY_BALANCE_PAGE_SIZE;

  /** The embedded (scoped) presentation hides the toolbar's filter bar and page title. */
  readonly isEmbedded = Boolean(this.relatedScope);

  private list!: ListPageController<InventoryBalance, InventoryFilters>;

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

  readonly columns = translatedComputed(() => inventoryBalanceColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => inventoryBalanceFilters(this.i18n));
  readonly lowStockLabels = translatedComputed(() => inventoryLowStockLabels(this.i18n));
  readonly lowStockValue = inventoryLowStockValue;
  readonly lowStockVariant = inventoryLowStockVariant;

  ngOnInit(): void {
    this.list = new ListPageController<InventoryBalance, InventoryFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: INVENTORY_FILTER_SPEC,
        fetch: (query) => this.api.listBalances(query),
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
}
