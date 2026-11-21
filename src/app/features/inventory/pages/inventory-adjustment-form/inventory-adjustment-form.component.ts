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
import { map } from 'rxjs';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { InventoryAdjustmentPayload, InventoryVariant } from '@domain/models/inventory.model';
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

/** Posts a stock correction; the variant picker searches the vendor's catalogue. */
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
    EntitySelectComponent,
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

  // Keep identities from earlier searches: another row's results must not
  // discard the details of a variant already chosen on this form.
  private readonly knownVariants = signal<ReadonlyMap<number, InventoryVariant>>(new Map());
  readonly variantDetails = (id: number) => this.knownVariants().get(id);
  // EntitySelect owns the 300ms debounce and cancellation of superseded searches.
  readonly variantSource: EntitySelectSource = (query) =>
    this.api.listVariants({ search: query.search, page: 1, per_page: 20 }).pipe(
      map((page) => {
        if (!page) return undefined;
        this.knownVariants.update((known) => new Map([
          ...known,
          ...page.items.map((variant) => [variant.variant_id, variant] as const),
        ]));
        return {
          ...page,
          items: page.items.map((variant) => ({
            id: variant.variant_id,
            name: [variant.product_name, variant.variant_name, variant.sku]
              .filter(Boolean).join(' · ') || '#' + variant.variant_id,
          })),
        };
      }),
    );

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
    void this.router.navigate(['/inventory/adjustments']);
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
