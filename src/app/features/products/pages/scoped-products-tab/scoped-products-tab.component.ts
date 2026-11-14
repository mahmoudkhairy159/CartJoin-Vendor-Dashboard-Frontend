import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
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
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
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
import {
  ProductFilters,
  ScopedProductScopeKey,
  SCOPED_PRODUCTS_SORTABLE_COLUMNS,
  scopedProductFilterSpec,
} from '../../models/product-filters.model';
import { BrandsReferenceApiService } from '../../services/brands-reference-api.service';
import { CategoriesReferenceApiService } from '../../services/categories-reference-api.service';
import { ProductsApiService } from '../../services/products-api.service';
import { PRODUCT_PERMISSIONS } from '../../products.permissions';
import {
  canSubmitForReview,
  productStatusLabels,
  productStatusVariant,
  productTypeLabels,
  scopedProductColumns,
  scopedProductFilters,
  scopedProductSortDefinition,
} from '../product-views';

/**
 * The brand / category detail pages' Products tab: that parent entity's
 * products as a URL-driven list — the same `GET product/products` endpoint
 * the products page uses, with the parent id pinned through the list
 * controller's `fixedFilters`. The scope never reaches the URL or the filter
 * bar, so it cannot be widened by editing query params; tenant and vendor
 * scoping stay server-side (`ProductController::indexFilters()`), exactly as
 * on the admin brand / category pages.
 */
@Component({
  selector: 'app-scoped-products-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './scoped-products-tab.component.html',
  styleUrl: './scoped-products-tab.component.scss',
})
export class ScopedProductsTabComponent implements OnInit {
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
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PRODUCT_PERMISSIONS;

  /** The parent dimension this tab is pinned to (brand or category). */
  readonly scopeKey = input.required<ScopedProductScopeKey>();

  readonly scopeId = input.required<number>();

  readonly sortableColumns = SCOPED_PRODUCTS_SORTABLE_COLUMNS;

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

  readonly columns = translatedComputed(() => scopedProductColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() =>
    scopedProductFilters(
      this.i18n,
      {
        brand: (query) => this.brandsApi.list(query),
        category: (query) => this.categoriesApi.list(query),
      },
      this.scopeKey(),
    ),
  );
  readonly sortDefinition = translatedComputed(() => scopedProductSortDefinition(this.i18n));
  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly statusVariant = productStatusVariant;
  readonly canSubmitRow = canSubmitForReview;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('products.actions.create')
      : null,
  );

  ngOnInit(): void {
    // Read through closures so the scope re-anchors if the host page ever
    // re-binds a different parent entity while the tab stays mounted.
    const currentScopeKey = () => this.scopeKey();
    const currentScopeId = () => this.scopeId();

    this.list = new ListPageController<Product, ProductFilters>(
      {
        get filters() {
          return scopedProductFilterSpec(currentScopeKey());
        },
        get fixedFilters() {
          return { [currentScopeKey()]: currentScopeId() };
        },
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
    this.confirm.run(
      {
        title: 'products.submit.title',
        body: 'products.submit.prompt',
        bodyParams: { name: row.name ?? `#${row.id}` },
        confirmLabel: 'products.actions.submit',
      },
      () => this.api.submitForReview(row.id),
      {
        success: 'products.submit.success',
        onSuccess: () => this.list.reload(),
      },
    );
  }
}
