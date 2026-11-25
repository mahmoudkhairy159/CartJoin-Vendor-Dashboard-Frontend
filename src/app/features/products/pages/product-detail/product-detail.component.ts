import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { Product, ProductImageSummary } from '@domain/models/product.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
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
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { ProductsApiService } from '../../services/products-api.service';
import { PRODUCT_PERMISSIONS, PRODUCT_PRICE_PERMISSIONS } from '../../products.permissions';
import { PricingTabComponent } from './pricing-tab/pricing-tab.component';
import { ProductReviewComponent } from './product-review/product-review.component';
import { ProductReviewDraftStore } from '../../services/product-review-draft.store';
import {
  canSubmitForReview,
  productStatusLabels,
  productStatusVariant,
  productTypeLabels,
  productVariantColumns,
} from '../product-views';

/**
 * One vendor-owned product: its draft content plus a prominent
 * "Submit for review" action when the current status allows it
 * (`ProductStatus.DRAFT` only — see {@link canSubmitForReview}).
 *
 * There is no edit-in-place status control here or anywhere on this feature:
 * `submitForReview()` is a dedicated endpoint call, never a form field, and it
 * is the only lifecycle transition a vendor can trigger.
 *
 * ## Tab set
 *
 * Eight tabs. The first four are fed by the single `show` response — the page
 * itself issues exactly one request, and none of those four adds an endpoint:
 *
 * | tab      | source                                    |
 * | -------- | ----------------------------------------- |
 * | overview | the record's own columns + `translations` |
 * | media    | `images[]` (show-only, read-only)         |
 * | variants | `variants[]` (show-only, read-only)       |
 * | pricing  | `GET pricing/product-prices` per variant  |
 *
 * `media` and `variants` are split out of what used to be one stacked
 * overview: `images[]` had been on the response since the resource was written
 * and was rendered nowhere at all, and the variants table buried the record's
 * own facts below a table that is usually the longest thing on the page.
 *
 * ### The four scoped related lists
 *
 * Stock levels, Reviews, Product questions and Orders come from
 * {@link relatedDetailTabs}, bound as `[relatedTabs]`: `app-detail-tabs`
 * renders each as an `<app-related-list>` that lazy-loads the real list
 * component under a `RELATED_LIST_SCOPE` of `{ productId }`, and hides any tab
 * the role lacks the permission for.
 *
 * Each list's scope is honest on **both** sides:
 *
 * - server: `InventoryBalanceFilter::productId()`, `ReviewFilter::productId()`,
 *   `ProductQuestionFilter::productId()` and `OrderFilter::productId()` are all
 *   applied *after* the repository's vendor-ownership scope, so a `productId`
 *   can only narrow inside this vendor's own records, never widen;
 * - client: each list component reads `RELATED_LIST_SCOPE` into
 *   `ListPageController`'s `fixedFilters`, which are re-applied over the URL
 *   query on every request — so a hand-written `?productId=` cannot loosen the
 *   embedded list, and no tab can quietly become the vendor's whole list under
 *   this product's name.
 *
 * `[filterSpecs]` is not bound: `selectTab` already clears every related tab's
 * own filter keys (plus the generic page/search/sort ones) on a tab switch,
 * and the four show-fed tabs above contribute no list-query params of their
 * own for a sibling to inherit.
 */
@Component({
  selector: 'app-product-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    ImagePreviewComponent,
    AppImageComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    PricingTabComponent,
    ProductReviewComponent,
    StatusChipComponent,
  ],
  templateUrl: './product-detail.component.html',
  providers: [ProductReviewDraftStore],
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  private readonly api = inject(ProductsApiService);
  private readonly reviewDraft = inject(ProductReviewDraftStore);

  hasUnsavedChanges(): boolean {
    return this.reviewDraft.hasDraft();
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingReview(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;
  private readonly confirm = createConfirmAction();

  readonly permissions = PRODUCT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  /** A reload over an already-rendered record: dims the page instead of blanking it. */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Product | null>(null);
  readonly productId = signal<number | null>(null);

  /**
   * Gallery order as the storefront would show it: the primary image first,
   * then `sort_order`, then id — `images[]` arrives in whatever order the
   * eager-load produced, which is not a presentation order.
   */
  readonly galleryImages = computed<readonly ProductImageSummary[]>(() =>
    [...(this.record()?.images ?? [])].sort(
      (left, right) =>
        Number(right.is_primary) - Number(left.is_primary) ||
        left.sort_order - right.sort_order ||
        left.id - right.id,
    ),
  );

  readonly variants = computed(() => this.record()?.variants ?? []);

  /**
   * Counts are read off the loaded record, so a tab label says how much is
   * behind it before it is opened. `mat-tab-group` tracks by `tab.id`, so
   * recomputing this array on reload re-labels rather than re-creates.
   */
  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'products.detail.tabs.overview', icon: 'ri-file-list-3-line' },
    {
      id: 'publication-review',
      labelKey: 'productReview.title',
      icon: 'ri-file-list-3-line',
      permission: PRODUCT_PERMISSIONS.show,
    },
    {
      id: 'media',
      labelKey: 'products.detail.tabs.media',
      icon: 'ri-image-2-line',
      count: this.galleryImages().length,
    },
    {
      id: 'variants',
      labelKey: 'products.detail.tabs.variants',
      icon: 'ri-list-settings-line',
      count: this.variants().length,
    },
    {
      id: 'pricing',
      labelKey: 'products.detail.tabs.pricing',
      icon: 'ri-price-tag-3-line',
      permission: PRODUCT_PRICE_PERMISSIONS.show,
    },
  ]);

  /**
   * The scoped related lists, appended after the four show-fed tabs.
   *
   * `relatedDetailTabs` memoizes on `(type, id)`, so a reload of the same
   * record returns the identical array and the open related list stays
   * mounted instead of tearing down and refetching.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('product', this.record()?.id));

  readonly statusLabels = translatedComputed(() => productStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => productTypeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('products.emptyValue'));
  readonly variantColumns = translatedComputed(() => productVariantColumns(this.i18n));
  readonly variantStatusLabels = translatedComputed<Record<string | number, string>>(() => ({
    1: this.i18n.instant('status.active'),
    0: this.i18n.instant('status.inactive'),
  }));
  readonly publishableLabels = translatedComputed<Record<string | number, string>>(() => ({
    1: this.i18n.instant('products.detail.publishableYes'),
    0: this.i18n.instant('products.detail.publishableNo'),
  }));
  readonly statusVariant = productStatusVariant;
  readonly canSubmit = canSubmitForReview;

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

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

  /**
   * One locale's stored value, read from `translations` rather than the
   * active-locale accessor — the point of this block is to show what is
   * actually stored per locale, including a gap.
   */
  translation(
    record: Product,
    locale: 'en' | 'ar',
    field: 'name' | 'slug' | 'description',
  ): string {
    return translationField(record.translations, locale, field) || this.dash();
  }

  imageAlt(image: ProductImageSummary, record: Product): string {
    return image.alt_text ?? record.name ?? '';
  }

  confirmSubmitForReview(record: Product): void {
    void this.router.navigate(['/products', record.id], {
      queryParams: { tab: 'publication-review' },
    });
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
    this.recordRead?.unsubscribe();

    // A submit-for-review refresh re-reads the SAME record. Blanking the page
    // back to the loading skeleton would tear down the open tab (and the
    // pricing tab's own fetch) for a record that is already on screen, so a
    // same-id reload dims instead.
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.recordRead = this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (product) => {
          this.refreshing.set(false);
          if (!product) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(product);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.refreshing.set(false);
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(apiErrorMessage(error));
          if (!isRefresh) {
            this.status.set('error');
          }
        },
      });
  }
}
