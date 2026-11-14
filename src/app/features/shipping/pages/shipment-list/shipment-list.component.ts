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
import { Shipment } from '../../models/shipment.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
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
import { SHIPPING_PERMISSIONS } from '../../shipping.permissions';
import { SHIPMENT_FILTER_SPEC, ShipmentFilters } from '../../models/shipment-filters.model';
import { SHIPMENT_PAGE_SIZE, ShippingApiService } from '../../services/shipping-api.service';
import {
  shipmentColumns,
  shipmentFilters,
  shipmentStatusLabels,
  shipmentStatusVariant,
} from '../shipping-views';

/**
 * Shipments backing at least one line of an order this vendor sold.
 *
 * **No page-size selector.** `ShipmentController::index` (vendor) hardcodes
 * `paginate(15)` and ignores any `per_page` sent — so `[pageSizeOptions]` is
 * pinned to a single-element array. Angular Material's `mat-paginator` hides
 * its page-size dropdown entirely once there is nothing to choose between
 * (`pageSizeOptions.length <= 1`), which reads as "no control" rather than
 * "a control that does nothing" while still reusing the shared
 * `data-table`/`paginator` chrome (prev/next/page-number stay functional).
 */
@Component({
  selector: 'app-shipment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './shipment-list.component.html',
  styleUrl: './shipment-list.component.scss',
})
export class ShipmentListComponent implements OnInit {
  /** Lets the order-detail page embed this list scoped to one order. */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = SHIPPING_PERMISSIONS;
  readonly pageSize = SHIPMENT_PAGE_SIZE;
  /** No meaningful choice — see the class doc. */
  readonly pageSizeOptions = [SHIPMENT_PAGE_SIZE] as const;

  private list!: ListPageController<Shipment, ShipmentFilters>;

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

  readonly columns = translatedComputed(() => shipmentColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => shipmentFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('shipping.emptyValue'));

  readonly statusVariant = shipmentStatusVariant;

  /** The embedded (scoped) presentation hides the toolbar's filter bar. */
  readonly isEmbedded = Boolean(this.relatedScope);

  ngOnInit(): void {
    this.list = new ListPageController<Shipment, ShipmentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: SHIPMENT_FILTER_SPEC,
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

  detailLink(row: Shipment): (string | number)[] {
    return ['/shipping', row.id];
  }
}
