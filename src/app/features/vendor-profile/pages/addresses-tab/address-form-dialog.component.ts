import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  VendorAddress,
  VendorAddressPayload,
  VendorAddressType,
} from '../../models/vendor-address.model';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';

export interface AddressFormDialogData {
  address: VendorAddress | null;
}

/** `Store`/`UpdateVendorAddressRequest` — `max:500` / `max:500` / `max:50` / `max:50`. */
const ADDRESS_MAX_LENGTHS = Object.freeze({
  line1: 500,
  line2: 500,
  postal_code: 50,
  phone: 50,
});

const ADDRESS_TYPES: readonly { value: VendorAddressType; labelKey: string }[] = [
  { value: 1, labelKey: 'vendorProfile.addresses.types.legal' },
  { value: 2, labelKey: 'vendorProfile.addresses.types.warehouse' },
  { value: 3, labelKey: 'vendorProfile.addresses.types.office' },
  { value: 4, labelKey: 'vendorProfile.addresses.types.returns' },
];

/**
 * Create/edit form for one vendor address.
 *
 * Country/state/city go through `app-geo-cascade` — the same picker
 * `vendor-admin-form` uses — rather than raw numeric inputs. The resource
 * still carries only the ids (`VendorAddressResource` exposes no resolved area
 * names), but the cascade resolves an id back to its label through
 * `GeoLookupService`, so an operator never has to know a database id. It also
 * owns the correlated-clear rules (changing a country wipes the state and
 * city) that a hand-rolled trio of inputs cannot express.
 */
@Component({
  selector: 'app-address-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    GeoCascadeComponent,
  ],
  templateUrl: './address-form-dialog.component.html',
})
export class AddressFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorAddressesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  readonly data = inject<AddressFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AddressFormDialogComponent, boolean>);

  readonly addressTypes = ADDRESS_TYPES;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isEdit = this.data.address !== null;

  readonly maxLengths = ADDRESS_MAX_LENGTHS;

  /**
   * Every field mirrors `Store`/`UpdateVendorAddressRequest`, which are
   * byte-identical and make *all eight* fields `nullable` — so there is no
   * required marker anywhere in this form, on purpose.
   *
   * The group-level `notEmptyAddress` rule is the one client-side addition.
   * The backend accepts a completely empty body and will happily persist a row
   * of nulls; nothing in the product wants that, and the row it creates cannot
   * be told apart from the others in the table. Rejecting only the all-blank
   * case cannot refuse anything a reader actually meant to save.
   */
  readonly form = this.fb.group(
    {
      type: this.fb.control<VendorAddressType | null>(this.data.address?.type ?? null),
      country_id: this.fb.control<number | null>(this.data.address?.country_id ?? null),
      state_id: this.fb.control<number | null>(this.data.address?.state_id ?? null),
      city_id: this.fb.control<number | null>(this.data.address?.city_id ?? null),
      line1: [this.data.address?.line1 ?? '', Validators.maxLength(ADDRESS_MAX_LENGTHS.line1)],
      line2: [this.data.address?.line2 ?? '', Validators.maxLength(ADDRESS_MAX_LENGTHS.line2)],
      postal_code: [
        this.data.address?.postal_code ?? '',
        Validators.maxLength(ADDRESS_MAX_LENGTHS.postal_code),
      ],
      // `max:50` and nothing else on the backend — deliberately *not* the E.164
      // rule the vendor profile's own `phone` carries, which is a `regex` rule
      // there and absent here.
      phone: [this.data.address?.phone ?? '', Validators.maxLength(ADDRESS_MAX_LENGTHS.phone)],
    },
    { validators: notEmptyAddressValidator },
  );

  error(controlName: 'line1' | 'line2' | 'postal_code' | 'phone'): string | null {
    return fieldError(this.form.controls[controlName], {
      maxlength: 'vendorProfile.addresses.form.errors.tooLong',
    });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      // `begin()` puts the generic `validation.summary` up whenever the form
      // is invalid, but "some required details are missing" is wrong here —
      // nothing on this form is required. When the all-blank rule is the only
      // thing failing, the summary says what actually needs to happen.
      if (this.form.hasError('emptyAddress')) {
        this.submitState.setFormError('vendorProfile.addresses.form.errors.empty');
      }
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorAddressPayload = {
      type: raw.type,
      country_id: raw.country_id,
      state_id: raw.state_id,
      city_id: raw.city_id,
      line1: raw.line1.trim() || null,
      line2: raw.line2.trim() || null,
      postal_code: raw.postal_code.trim() || null,
      phone: raw.phone.trim() || null,
    };

    const address = this.data.address;
    const request = address ? this.api.update(address.id, payload) : this.api.create(payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.dialogRef.close(true);
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}

/**
 * Rejects an address in which nothing at all was filled in. `type` alone does
 * not count — a bare "Warehouse" with no country, no lines and no phone
 * describes nothing.
 */
function notEmptyAddressValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as Record<string, unknown> | null;
  if (value === null) {
    return null;
  }

  const filled = ['country_id', 'state_id', 'city_id', 'line1', 'line2', 'postal_code', 'phone']
    .map((key) => value[key])
    .some((entry) =>
      typeof entry === 'string' ? entry.trim() !== '' : entry !== null && entry !== undefined,
    );

  return filled ? null : { emptyAddress: true };
}
