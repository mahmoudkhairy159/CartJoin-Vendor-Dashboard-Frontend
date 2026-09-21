import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Product } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ProductsApiService } from '../../services/products-api.service';
import { PRODUCT_PERMISSIONS, PRODUCT_PRICE_PERMISSIONS } from '../../products.permissions';
import { PricingTabComponent } from './pricing-tab/pricing-tab.component';
import {
  canSubmitForReview,
  productStatusLabels,
  productStatusVariant,
  productTypeLabels,
  productVariantColumns,
} from '../product-views';

const DETAIL_TABS: readonly DetailTabDescriptor[] = [
  { id: 'overview', labelKey: 'products.detail.tabs.overview', icon: 'ri-file-list-3-line' },
  {
    id: 'pricing',
    labelKey: 'products.detail.tabs.pricing',
    icon: 'ri-price-tag-3-line',
    permission: PRODUCT_PRICE_PERMISSIONS.show,
  },
];

/**
 * One vendor-owned product: its draft content plus a prominent
 * "Submit for review" action when the current status allows it
 * (`ProductStatus.DRAFT` only — see {@link canSubmitForReview}).
 *
 * There is no edit-in-place status control here or anywhere on this feature:
 * `submitForReview()` is a dedicated endpoint call, never a form field, and it
 * is the only lifecycle transition a vendor can trigger.
 */
@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityCardComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    PricingTabComponent,
    StatusChipComponent,
  ],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  private readonly api = inject(ProductsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = PRODUCT_PERMISSIONS;
  readonly detailTabs = DETAIL_TABS;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Product | null>(null);
  readonly productId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('products.emptyValue'));
  readonly variantColumns = translatedComputed(() => productVariantColumns(this.i18n));
  readonly variantStatusLabels = translatedComputed<Record<string | number, string>>(() => ({
    1: this.i18n.instant('status.active'),
    0: this.i18n.instant('status.inactive'),
  }));
  readonly statusVariant = productStatusVariant;
  readonly canSubmit = canSubmitForReview;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.productId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.productId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/products']);
  }

  editLink(record: Product): (string | number)[] {
    return ['/products', record.id, 'edit'];
  }

  categoryNames(record: Product): string {
    const names = (record.categories ?? []).map((category) => category.name).filter(Boolean);
    return names.length > 0 ? names.join(', ') : this.dash();
  }

  confirmSubmitForReview(record: Product): void {
    this.confirm.run(
      {
        title: 'products.submit.title',
        body: 'products.submit.prompt',
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: 'products.actions.submit',
      },
      () => this.api.submitForReview(record.id),
      {
        success: 'products.submit.success',
        onSuccess: () => this.reload(),
      },
    );
  }

  private canDestroy(): boolean {
    return this.permissionService.has(this.session.vendorAdmin()?.role, this.permissions.destroy);
  }

  confirmDelete(record: Product): void {
    if (!this.canDestroy()) {
      return;
    }
    this.confirm.run(
      {
        title: 'products.delete.title',
        body: 'products.delete.prompt',
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: 'products.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'products.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('products.delete.notFound');
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (product) => {
          if (!product) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(product);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }
}
