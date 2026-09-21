import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { InventoryAdjustmentPayload } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { InventoryApiService } from '../../services/inventory-api.service';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';

interface AdjustmentItemControls {
  variant_id: FormControl<number | null>;
  quantity_change: FormControl<number | null>;
}

/** `StoreInventoryAdjustmentRequest`: `reason` is `['required','string','max:255']`. */
const REASON_MAX_LENGTH = 255;

/** `StoreInventoryAdjustmentRequest`: `quantity_change` must not be `0` (a no-op the backend rejects). */
function nonZeroValidator(control: AbstractControl): ValidationErrors | null {
  return control.value === 0 ? { nonZero: true } : null;
}

/**
 * Posts one stock correction. Create-only — there is no adjustment
 * list/detail/edit route on this guard (`Modules/Inventory/routes/vendor-api.php`
 * registers only `POST inventory/adjustments`), so a successful submit has
 * nowhere to navigate to but back to the balance list, which reloads to show
 * the new figures.
 *
 * **Known UX gap:** `variant_id` is a plain numeric input, not an
 * `entity-select`. This guard exposes no variant-lookup endpoint at all — no
 * `list-dropdown` on `product/products`, no variant sub-route, nothing under
 * `Modules/Inventory/routes/vendor-api.php` either — so there is nothing to
 * back a picker with. The operator must know the variant id already (e.g.
 * from the product detail page). Revisit once/if a vendor-scoped variant
 * lookup ships.
 */
@Component({
  selector: 'app-inventory-adjustment-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    ActionButtonComponent,
    AlertComponent,
  ],
  templateUrl: './inventory-adjustment-form.component.html',
  styleUrl: './inventory-adjustment-form.component.scss',
})
export class InventoryAdjustmentFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InventoryApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = INVENTORY_PERMISSIONS;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly items = new FormArray<FormGroup<AdjustmentItemControls>>([this.createItemGroup()]);

  /** Mirrored onto the input so the cap applies at the keyboard, not only on submit. */
  readonly reasonMaxLength = REASON_MAX_LENGTH;

  readonly form = this.fb.group({
    reason: this.fb.control<string>('', [
      Validators.required,
      Validators.maxLength(REASON_MAX_LENGTH),
    ]),
    notes: this.fb.control<string>(''),
    items: this.items,
  });

  /**
   * The `FormArray` is not reactive on its own — bumped on every add/remove so
   * the template (which reads `itemRows()`, never `items.controls` directly)
   * re-renders under `OnPush`. Mirrors `working-hours-editor`'s pattern.
   */
  private readonly itemsRevision = signal(0);

  readonly itemRows = computed(() => {
    this.itemsRevision();
    return this.items.controls;
  });

  readonly canRemoveRow = computed(() => {
    this.itemsRevision();
    return this.items.length > 1;
  });

  addRow(): void {
    this.items.push(this.createItemGroup());
    this.itemsRevision.update((value) => value + 1);
  }

  removeRow(index: number): void {
    if (this.items.length <= 1) {
      return;
    }
    this.items.removeAt(index);
    this.itemsRevision.update((value) => value + 1);
  }

  reasonError(): string | null {
    return fieldError(this.form.controls.reason, { maxlength: 'validation.maxLength' });
  }

  variantIdError(row: FormGroup<AdjustmentItemControls>): string | null {
    return fieldError(row.controls.variant_id);
  }

  quantityChangeError(row: FormGroup<AdjustmentItemControls>): string | null {
    if (row.controls.quantity_change.touched && row.controls.quantity_change.hasError('nonZero')) {
      return 'inventory.adjustmentForm.validation.quantityNonZero';
    }
    return fieldError(row.controls.quantity_change);
  }

  backToList(): void {
    void this.router.navigate(['/inventory']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: InventoryAdjustmentPayload = {
      reason: raw.reason.trim(),
      notes: blankToNull(raw.notes),
      items: raw.items.map((item) => ({
        variant_id: item.variant_id as number,
        quantity_change: item.quantity_change as number,
      })),
    };

    this.api
      .createAdjustment(payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.toast.success('inventory.adjustmentForm.success');
          this.backToList();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  private createItemGroup(): FormGroup<AdjustmentItemControls> {
    return new FormGroup<AdjustmentItemControls>({
      variant_id: new FormControl<number | null>(null, {
        validators: [Validators.required, Validators.min(1)],
      }),
      quantity_change: new FormControl<number | null>(null, {
        validators: [Validators.required, nonZeroValidator],
      }),
    });
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
