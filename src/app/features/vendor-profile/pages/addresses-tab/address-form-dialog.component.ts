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
import { VendorAddress, VendorAddressPayload, VendorAddressType } from '../../models/vendor-address.model';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';

export interface AddressFormDialogData {
  address: VendorAddress | null;
}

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

  readonly form = this.fb.group({
    type: this.fb.control<VendorAddressType | null>(this.data.address?.type ?? null),
    country_id: this.fb.control<number | null>(this.data.address?.country_id ?? null),
    state_id: this.fb.control<number | null>(this.data.address?.state_id ?? null),
    city_id: this.fb.control<number | null>(this.data.address?.city_id ?? null),
    line1: [this.data.address?.line1 ?? '', Validators.maxLength(500)],
    line2: [this.data.address?.line2 ?? '', Validators.maxLength(500)],
    postal_code: [this.data.address?.postal_code ?? '', Validators.maxLength(50)],
    phone: [this.data.address?.phone ?? '', Validators.maxLength(50)],
  });

  error(controlName: 'line1' | 'line2' | 'postal_code' | 'phone'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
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
