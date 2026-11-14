import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  ScopedProductsTabComponent,
} from '@features/products/pages/scoped-products-tab/scoped-products-tab.component';
import {
  scopedProductFilterSpec,
} from '@features/products/models/product-filters.model';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { VendorCategory } from '../../models/category.model';
import { CategoriesApiService } from '../../services/categories-api.service';
import { CategoryParentNamesService } from '../../services/category-parent-names.service';

/**
 * One category — `GET category/categories/{id}`
 * (`Modules/Category/routes/vendor-api.php`). Cross-tenant ownership returns
 * 404, never 403 (`ResolveVendorTenantMiddleware` + controller scoping).
 *
 * The Products tab reuses the products list engine pinned to this category
 * (`fixedFilters: { categoryId }`) against `GET product/products?categoryId=…`
 * — the same endpoint and server-side dual scoping the products page uses.
 * The tab hides itself when the role lacks `vendor.products.show`.
 */
@Component({
  selector: 'app-category-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ScopedProductsTabComponent,
  ],
  templateUrl: './category-detail.component.html',
  styleUrl: './category-detail.component.scss',
})
export class CategoryDetailComponent {
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly parentNamesLoader = inject(CategoryParentNamesService);

  /**
   * id → name fallback for payloads without the `parent` object (older
   * deployed backend builds): the Parent fact renders the resolved name and
   * degrades to the muted `#id` only when neither source has it.
   */
  readonly parentNames = this.parentNamesLoader.parentNames;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly category = signal<VendorCategory | null>(null);
  readonly categoryId = signal<number | null>(null);

  readonly dash = '—';

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'categories.detail.tabs.overview', icon: 'ri-information-line' },
    {
      id: 'products',
      labelKey: 'categories.detail.tabs.products',
      icon: 'ri-shopping-bag-3-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
  ];

  /** Lets tab switches clear the products list's page/search/sort/filter params. */
  readonly categoryProductFilterSpec = scopedProductFilterSpec('categoryId');

  constructor() {
    this.parentNamesLoader.load();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.categoryId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.categoryId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/categories']);
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.category.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
