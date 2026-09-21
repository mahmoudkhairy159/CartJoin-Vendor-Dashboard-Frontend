import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ProductPriceType, ProductPriceTypeValues } from '@domain/enums/product-price-type';
import { ProductVariantSummary } from '@domain/models/product.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import {
  MoneyInputComponent,
  moneyStringValidator,
} from '@shared/components/money-input/money-input.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { fieldError } from '@shared/forms/form-errors';
import {
  ProductPrice,
  ProductPriceCreatePayload,
  ProductPriceUpdatePayload,
} from '../../../models/product-price.model';
import { ProductPricesApiService } from '../../../services/product-prices-api.service';

export interface PriceFormDialogData {
  price: ProductPrice | null;
  variants: readonly ProductVariantSummary[];
  /** The variant currently selected on the tab — preselects create, is fixed on edit. */
  defaultVariantId: number;
}

/**
 * Create/edit form for one `product_prices` row
 * (`StoreProductPriceRequest`/`UpdateProductPriceRequest`, vendor surface).
 *
 * `price` rides the shared `app-money-input` (decimal **string**, never a
 * number — CLAUDE.md hard rule 6); the backend's `min:0` means it is never
 * signed. `start_at`/`end_at` are date-only pickers: the backend's `date` rule
 * accepts a bare `YYYY-MM-DD` and the resource only ever displays a date
 * range, never a time-of-day.
 */
@Component({
  selector: 'app-price-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatSelectModule,
    ActionButtonComponent,
    DateFieldComponent,
    MoneyInputComponent,
  ],
  templateUrl: './price-form-dialog.component.html',
  styleUrl: './price-form-dialog.component.scss',
})
export class PriceFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductPricesApiService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<PriceFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<PriceFormDialogComponent, boolean>);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = this.data.price !== null;
  readonly variants = this.data.variants;
  readonly priceTypes = ProductPriceTypeValues;

  get typeLabelMap(): Readonly<Record<ProductPriceType, string>> {
    return {
      [ProductPriceType.REGULAR]: this.translate.instant('products.pricing.type.regular'),
      [ProductPriceType.WHOLESALE]: this.translate.instant('products.pricing.type.wholesale'),
      [ProductPriceType.MEMBER]: this.translate.instant('products.pricing.type.member'),
    };
  }

  readonly form = this.fb.group(
    {
      variant_id: [
        this.data.price?.variant_id ?? this.data.defaultVariantId,
        [Validators.required],
      ],
      type: [this.data.price?.type ?? ProductPriceType.REGULAR, [Validators.required]],
      price: [this.data.price?.price ?? '', [Validators.required, moneyStringValidator()]],
      min_quantity: [this.data.price?.min_quantity ?? 1, [Validators.required, Validators.min(1)]],
      start_at: this.fb.control<string | null>(this.toDateOnly(this.data.price?.start_at)),
      end_at: this.fb.control<string | null>(this.toDateOnly(this.data.price?.end_at)),
    },
    { validators: [dateRangeValidator('start_at', 'end_at', { allowEqual: true })] },
  );

  error(
    controlName: 'variant_id' | 'type' | 'price' | 'min_quantity' | 'start_at' | 'end_at',
  ): string | null {
    if (controlName === 'price') {
      return fieldError(this.form.controls.price, { pattern: 'validation.moneyFormat' });
    }
    return fieldError(this.form.controls[controlName]);
  }

  get dateRangeError(): string | null {
    return this.form.hasError('dateRange') ? 'validation.dateRange' : null;
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: ProductPriceCreatePayload = {
      variant_id: raw.variant_id,
      type: raw.type as ProductPriceType,
      price: raw.price,
      min_quantity: raw.min_quantity,
      start_at: raw.start_at,
      end_at: raw.end_at,
    };

    const price = this.data.price;
    const request = price
      ? this.api.update(price.id, payload satisfies ProductPriceUpdatePayload)
      : this.api.create(payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.dialogRef.close(true);
      },
      error: (error: ApiError) =>
        // Form control names already match the backend's snake_case error
        // keys (`variant_id`, `min_quantity`, ...), so no alias map is needed.
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        }),
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }

  /** The resource returns full ISO8601 instants; the picker only ever writes/reads `YYYY-MM-DD`. */
  private toDateOnly(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    return value.slice(0, 10);
  }
}
