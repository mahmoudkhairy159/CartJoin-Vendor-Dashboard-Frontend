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
import { InventoryAdjustment } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import {
  INVENTORY_ADJUSTMENT_FILTER_SPEC,
  InventoryAdjustmentFilters,
} from '../../models/inventory-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import {
  inventoryAdjustmentColumns,
  inventoryAdjustmentFilters,
  inventoryAdjustmentStatusLabels,
  inventoryAdjustmentStatusVariant,
} from '../inventory-views';

/**
 * The adjustments history — the read-back a vendor never had.
 *
 * `GET inventory/adjustments` existed and was typed on
 * `InventoryApiService.listAdjustments()`, but nothing called it: a vendor
 * could post an adjustment and then had no way to see it again, or to check
 * whether a pending one had been applied. Stock numbers moved with no
 * visible reason.
 *
 * Read-only, because the backend is: `InventoryAdjustmentController` declares
 * only `index` and `store`, so there is no row action here — correcting an
 * adjustment means posting another one, which is what the header button does.
 *
 * **Gated on `inventory.adjustments.create`, not a `.show` key.** That is the
 * backend's own gate on `index` (`InventoryAdjustmentController`'s constructor
 * applies `vendorPermission:inventory.adjustments.create` to both actions), so
 * a role that can read balances but not create adjustments cannot read this
 * list either. Matching it here means the nav entry and the route agree with
 * what the API will actually answer, rather than offering a page that 403s.
 */
@Component({
  selector: 'app-inventory-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './inventory-adjustment-list.component.html',
  styleUrl: './inventory-adjustment-list.component.scss',
})
export class InventoryAdjustmentListComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  readonly permissionsMap = INVENTORY_PERMISSIONS;

  private list!: ListPageController<InventoryAdjustment, InventoryAdjustmentFilters>;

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

  readonly columns = translatedComputed(() => inventoryAdjustmentColumns(this.i18n));
  readonly filterDefinitions = translatedComputed(() => inventoryAdjustmentFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => inventoryAdjustmentStatusLabels(this.i18n));
  readonly statusVariant = inventoryAdjustmentStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<InventoryAdjustment, InventoryAdjustmentFilters>(
      {
        filters: INVENTORY_ADJUSTMENT_FILTER_SPEC,
        // `listAdjustments` already defaults `per_page` to
        // `INVENTORY_BALANCE_PAGE_SIZE`; the controller has no page-size option
        // of its own.
        fetch: (query) => this.api.listAdjustments(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  /**
   * How many of this adjustment's lines the vendor can see. The vendor
   * surface returns only the lines it owns, so on a tenant-authored
   * adjustment spanning several vendors this is the reader's slice, not the
   * record's total — hence a count rather than a claim about the record.
   */
  lineCount(row: InventoryAdjustment): number {
    return row.items?.length ?? 0;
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
