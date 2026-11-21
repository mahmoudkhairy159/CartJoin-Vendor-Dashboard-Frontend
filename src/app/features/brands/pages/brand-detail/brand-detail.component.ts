import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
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
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  ScopedProductsTabComponent,
} from '@features/products/pages/scoped-products-tab/scoped-products-tab.component';
import {
  scopedProductFilterSpec,
} from '@features/products/models/product-filters.model';
import { PRODUCT_PERMISSIONS } from '@features/products/products.permissions';
import { VendorBrand } from '../../models/brand.model';
import { BrandsApiService } from '../../services/brands-api.service';

/**
 * One brand — `GET brands/{id}` (`Modules/Brand/routes/vendor-api.php`).
 * Cross-tenant ownership returns 404, never 403
 * (`ResolveVendorTenantMiddleware` + `BrandController` scoping).
 *
 * The Products tab reuses the products list engine pinned to this brand
 * (`fixedFilters: { brandId }`) against `GET product/products?brandId=…` —
 * the same endpoint and server-side dual scoping the products page uses.
 * The tab hides itself when the role lacks `vendor.products.show`.
 */
@Component({
  selector: 'app-brand-detail',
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
    ScopedProductsTabComponent,
  ],
  templateUrl: './brand-detail.component.html',
  styleUrl: './brand-detail.component.scss',
})
export class BrandDetailComponent {
  private readonly api = inject(BrandsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly brand = signal<VendorBrand | null>(null);
  readonly brandId = signal<number | null>(null);

  readonly dash = '—';

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'brands.detail.tabs.overview', icon: 'ri-information-line' },
    {
      id: 'products',
      labelKey: 'brands.detail.tabs.products',
      icon: 'ri-shopping-bag-3-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
  ];

  /** Lets tab switches clear the products list's page/search/sort/filter params. */
  readonly brandProductFilterSpec = scopedProductFilterSpec('brandId');

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.brandId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.brandId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/brands']);
  }

  private load(id: number): void {
    this.recordRead?.unsubscribe();

    this.status.set('loading');

    this.recordRead = this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.brand.set(found);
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
