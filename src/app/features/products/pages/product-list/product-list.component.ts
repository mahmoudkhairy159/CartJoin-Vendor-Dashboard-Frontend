import { ImageThumbnailComponent } from '@shared/components/image-thumbnail/image-thumbnail.component';
import { SavedViewsComponent, type SavedListView } from '@cartjoin/dashboard-core/saved-views';
import { WorkspaceStore } from '@core/auth/workspace.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Product } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { ListQuerySort } from '@shared/utils/list-query';
import { BrandsReferenceApiService } from '../../services/brands-reference-api.service';
import { CategoriesReferenceApiService } from '../../services/categories-reference-api.service';
import {
  PRODUCT_FILTER_SPEC,
  PRODUCT_SORTABLE_COLUMNS,
  ProductFilters,
} from '../../models/product-filters.model';
import { ProductsApiService } from '../../services/products-api.service';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import {
  canSubmitForReview,
  productColumns,
  productFilters,
  productSortDefinition,
  productStatusLabels,
  productStatusVariant,
} from '../product-views';

/**
 * Vendor's own catalog. No export/import control (this guard has neither
 * route) and no toggle-active action — the only lifecycle verb available from
 * this screen is submit-for-review, offered as a row action gated on both the
 * `submit` permission and the row's current status (see
 * {@link canSubmitForReview}).
 */
@Component({
  selector: 'app-product-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImageThumbnailComponent,
    SavedViewsComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    HasPermissionDirective,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss',
})
export class ProductListComponent implements OnInit {
  private readonly api = inject(ProductsApiService);
  private readonly brandsApi = inject(BrandsReferenceApiService);
  private readonly categoriesApi = inject(CategoriesReferenceApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  private readonly workspace = inject(WorkspaceStore);
  private readonly filterBar = viewChild(FilterBarComponent);
  readonly captureSavedViewFilters = (): FilterBarQuery =>
    this.filterBar()?.captureQuery() ?? this.filterQuery();

  readonly savedViewScope = computed(() => {
    const actor = this.session.vendorAdmin();
    if (!actor) return null;
    const tenant = this.workspace.activeTenantId();
    return tenant ? `vendor.products.${actor.id}.${tenant}` : null;
  });
  readonly savedViewLabels = translatedComputed(() => ({
    views: this.i18n.instant('savedViews.views'),
    name: this.i18n.instant('savedViews.name'),
    save: this.i18n.instant('savedViews.save'),
    remove: this.i18n.instant('savedViews.remove'),
    unavailable: this.i18n.instant('savedViews.unavailable'),
  }));

  restoreView(view: SavedListView): void {
    this.filterBar()?.resetPendingSearch(view.filters['search']);
    const sort =
      view.sort && this.sortableColumns.some((field) => field === view.sort?.field)
        ? view.sort
        : null;
    this.list.applyFilters(view.filters, sort);
  }

  readonly permissionsMap = PRODUCT_PERMISSIONS;

  private list!: ListPageController<Product, ProductFilters>;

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
  get sortState() {
    return this.list.sortState;
  }

  readonly sortableColumns = PRODUCT_SORTABLE_COLUMNS;

  readonly columns = translatedComputed(() => productColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() =>
    productFilters(this.i18n, {
      brand: (query) => this.brandsApi.list(query),
      category: (query) => this.categoriesApi.list(query),
    }),
  );
  readonly sortDefinition = translatedComputed(() => productSortDefinition(this.i18n));
  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly statusVariant = productStatusVariant;
  readonly canSubmitRow = canSubmitForReview;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('products.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<Product, ProductFilters>(
      {
        filters: PRODUCT_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applySort(sort: ListQuerySort | null): void {
    this.list.applySort(sort);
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

  create(): void {
    void this.router.navigate(['/products/new']);
  }

  detailLink(row: Product): (string | number)[] {
    return ['/products', row.id];
  }

  editLink(row: Product): (string | number)[] {
    return ['/products', row.id, 'edit'];
  }

  /**
   * Sends a `DRAFT` for review. The backend answers a message-only envelope
   * (no updated record), so the row's new status is only visible after the
   * list reloads.
   */
  confirmSubmitForReview(row: Product): void {
    void this.router.navigate(['/products', row.id], {
      queryParams: { tab: 'publication-review' },
    });
  }
}
