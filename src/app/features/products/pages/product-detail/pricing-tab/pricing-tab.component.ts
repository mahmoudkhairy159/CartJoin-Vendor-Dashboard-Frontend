import { MoneyPipe } from '@shared/pipes/money.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ProductPriceType, ProductPriceTypeValues } from '@domain/enums/product-price-type';
import { ProductVariantSummary } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import { ListStatus } from '@shared/utils/list-page';
import { ProductPrice } from '../../../models/product-price.model';
import { PRODUCT_PRICE_PERMISSIONS } from '../../../products.permissions';
import { ProductPricesApiService } from '../../../services/product-prices-api.service';
import { PriceFormDialogComponent, PriceFormDialogData } from './price-form-dialog.component';

/**
 * Prices belong to a variant, not the product itself
 * (`StoreProductPriceRequest.variant_id` is required, and the index route's
 * only meaningful filter is `variantId`) — so this tab keeps one variant
 * selected at a time and reloads whenever that selection changes. A simple
 * product still has exactly one variant row; the selector renders even then
 * so both product shapes go through the same code path.
 */
@Component({
  selector: 'app-product-pricing-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    MatSelectModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    ListPageComponent,
    StatusChipComponent,
    DateRangeComponent,
  ],
  templateUrl: './pricing-tab.component.html',
})
export class PricingTabComponent {
  private readonly api = inject(ProductPricesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionKeys = PRODUCT_PRICE_PERMISSIONS;
  readonly priceTypes = ProductPriceTypeValues;

  readonly variants = input.required<readonly ProductVariantSummary[]>();

  readonly selectedVariantId = signal<number | null>(null);
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<ProductPrice> | null>(null);
  readonly errorMessage = signal('errors.generic');
  private readonly pageIndex = signal(1);
  private readonly perPage = signal(10);

  readonly hasVariants = computed(() => this.variants().length > 0);
  readonly hasItems = computed(() => (this.page()?.items.length ?? 0) > 0);

  readonly selectedVariant = computed(
    () => this.variants().find((variant) => variant.id === this.selectedVariantId()) ?? null,
  );

  readonly activeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('products.pricing.active'),
    0: this.i18n.instant('products.pricing.inactive'),
  }));

  readonly typeLabels = translatedComputed<Readonly<Record<ProductPriceType, string>>>(() => ({
    [ProductPriceType.REGULAR]: this.i18n.instant('products.pricing.type.regular'),
    [ProductPriceType.WHOLESALE]: this.i18n.instant('products.pricing.type.wholesale'),
    [ProductPriceType.MEMBER]: this.i18n.instant('products.pricing.type.member'),
  }));

  /**
   * The `let-row` template context of `appDataTableCell` is untyped, so
   * `row.type` in the template is `any` — indexing a `Record<ProductPriceType,
   * string>` with an `any` key fails Angular's template type-checker (TS7053)
   * even though the runtime value is always a valid `ProductPriceType`.
   */
  typeLabelFor(row: ProductPrice): string {
    return this.typeLabels()[row.type] ?? row.type_label ?? '';
  }

  readonly columns = translatedComputed(() => [
    { key: 'type', header: this.i18n.instant('products.pricing.columns.type') },
    {
      key: 'price',
      header: this.i18n.instant('products.pricing.columns.price'),
      align: 'end' as const,
    },
    {
      key: 'min_quantity',
      header: this.i18n.instant('products.pricing.columns.minQuantity'),
      align: 'end' as const,
    },
    { key: 'validity', header: this.i18n.instant('products.pricing.columns.validity') },
    { key: 'is_active', header: this.i18n.instant('products.pricing.columns.status') },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' as const },
  ]);

  constructor() {
    // Defaults to the first variant, and re-anchors if the previously
    // selected variant disappears from a reloaded product record.
    effect(() => {
      const variants = this.variants();
      const current = this.selectedVariantId();
      if (current !== null && variants.some((variant) => variant.id === current)) {
        return;
      }
      this.selectedVariantId.set(variants[0]?.id ?? null);
    });

    effect(() => {
      const variantId = this.selectedVariantId();
      if (variantId === null) {
        this.page.set(null);
        this.status.set('ready');
        return;
      }
      this.load(variantId);
    });
  }

  selectVariant(variantId: number): void {
    if (variantId === this.selectedVariantId()) {
      return;
    }
    this.pageIndex.set(1);
    this.selectedVariantId.set(variantId);
  }

  reload(): void {
    const variantId = this.selectedVariantId();
    if (variantId !== null) {
      this.load(variantId);
    }
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.pageIndex.set(event.page);
    this.perPage.set(event.per_page);
    this.reload();
  }

  create(): void {
    this.openDialog(null);
  }

  edit(price: ProductPrice): void {
    this.openDialog(price);
  }

  confirmDelete(price: ProductPrice): void {
    this.confirm.run(
      {
        title: 'products.pricing.delete.title',
        body: 'products.pricing.delete.body',
        bodyParams: { price: price.price },
        destructive: true,
      },
      () => this.api.destroy(price.id),
      { success: 'products.pricing.delete.success', onSuccess: () => this.reload() },
    );
  }

  private openDialog(price: ProductPrice | null): void {
    const variantId = price?.variant_id ?? this.selectedVariantId();
    if (variantId === null) {
      return;
    }

    this.dialog
      .open<PriceFormDialogComponent, PriceFormDialogData, boolean>(PriceFormDialogComponent, {
        data: { price, variants: this.variants(), defaultVariantId: variantId },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.reload();
        }
      });
  }

  private load(variantId: number): void {
    this.status.set('loading');

    this.api
      .listForVariant(variantId, { page: this.pageIndex(), per_page: this.perPage() })
      .pipe(
        tap((page) => {
          if (!page) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.page.set(page);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
