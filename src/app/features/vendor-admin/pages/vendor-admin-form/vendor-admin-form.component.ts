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
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { LatLng } from '@core/maps/geocoding.service';
import { VendorAdminAddressType, VendorAdminAddressTypeValues } from '@domain/enums/vendor-admin-address-type';
import { VendorAdminGender, VendorAdminGenderValues } from '@domain/enums/vendor-admin-gender';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { GeoCascadeComponent } from '@features/geo/components/geo-cascade/geo-cascade.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocationPickerFieldComponent } from '@shared/components/location-picker/location-picker-field.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  VendorAdminStaff,
  VendorAdminStaffCreatePayload,
  VendorAdminStaffUpdatePayload,
} from '../../models/vendor-admin-staff.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_STAFF_PERMISSIONS } from '../../vendor-admin.permissions';

/** Every control path `error()` can be asked about, dotted like the 422 keys. */
export type VendorAdminFormField =
  | 'name'
  | 'phone'
  | 'email'
  | 'password'
  | 'password_confirmation'
  | 'role_id'
  | 'is_active'
  | 'is_owner'
  | `profile.${'preferred_locale' | 'bio' | 'date_of_birth' | 'gender' | 'nationality' | 'national_id'}`
  | `address.${'type' | 'label' | 'phone' | 'address' | 'country_id' | 'state_id' | 'city_id' | 'postal_code'}`;

/**
 * Create/edit one vendor staff member. Matches `StoreVendorAdminRequest`'s
 * nested `profile{}`/`address{}` shape — see
 * `models/vendor-admin-staff.model.ts`'s header comment for why those two
 * bags' exact field lists are inferred from the request rules rather than an
 * independently confirmed resource.
 *
 * Password is required on create, optional on edit: the field is only
 * included in the payload when the operator actually typed something.
 */
@Component({
  selector: 'app-vendor-admin-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    GeoCascadeComponent,
    LoadingBlockComponent,
    LocationPickerFieldComponent,
    PasswordFieldComponent,
  ],
  templateUrl: './vendor-admin-form.component.html',
})
export class VendorAdminFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorAdminsApiService);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = VENDOR_STAFF_PERMISSIONS;
  readonly addressTypes = VendorAdminAddressTypeValues;
  readonly genders = VendorAdminGenderValues;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly staffId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.staffId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'vendorStaff.form.createTitle' : 'vendorStaff.form.editTitle',
  );

  readonly roleSource = (query: { search?: string }) => this.rolesApi.listDropdown(query.search);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    phone: ['', [Validators.required, Validators.pattern(/^\+?\d{10,14}$/)]],
    email: ['', [Validators.email]],
    password: [''],
    password_confirmation: [''],
    role_id: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
    is_owner: this.fb.control(false),
    profile: this.fb.group({
      preferred_locale: this.fb.control<string>(''),
      bio: this.fb.control<string>(''),
      date_of_birth: this.fb.control<string>(''),
      gender: this.fb.control<VendorAdminGender | null>(null),
      nationality: this.fb.control<string>(''),
      national_id: this.fb.control<string>(''),
    }),
    address: this.fb.group({
      type: this.fb.control<VendorAdminAddressType | null>(null),
      label: this.fb.control<string>(''),
      phone: this.fb.control<string>(''),
      address: this.fb.control<string>(''),
      location: this.fb.control<LatLng | null>(null),
      country_id: this.fb.control<number | null>(null),
      state_id: this.fb.control<number | null>(null),
      city_id: this.fb.control<number | null>(null),
      postal_code: this.fb.control<string>(''),
    }),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.staffId.set(id);
      if (id === null) {
        this.form.controls.password.setValidators([Validators.required, Validators.minLength(8)]);
        this.form.controls.password.updateValueAndValidity();
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /**
   * Every key `mapLaravelErrorsToForm` can reach, not just the four top-level
   * account fields: a 422 on `profile.*`/`address.*` lands on those nested
   * controls, and without a slot per key the message was mapped and then never
   * rendered anywhere.
   */
  error(field: VendorAdminFormField): string | null {
    const control = this.form.get(field);
    return control ? fieldError(control) : null;
  }

  reload(): void {
    const id = this.staffId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/vendor-staff']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.staffId();
    const location = raw.address.location;

    const base = {
      role_id: raw.role_id,
      name: raw.name.trim(),
      email: raw.email.trim(),
      phone: raw.phone.trim(),
      is_active: raw.is_active ? 1 : 0,
      is_owner: raw.is_owner ? 1 : 0,
      profile: {
        preferred_locale: blankToNull(raw.profile.preferred_locale),
        bio: blankToNull(raw.profile.bio),
        date_of_birth: blankToNull(raw.profile.date_of_birth),
        gender: raw.profile.gender,
        nationality: blankToNull(raw.profile.nationality),
        national_id: blankToNull(raw.profile.national_id),
      },
      address: {
        type: raw.address.type,
        label: blankToNull(raw.address.label),
        phone: blankToNull(raw.address.phone),
        address: blankToNull(raw.address.address),
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        country_id: raw.address.country_id,
        state_id: raw.address.state_id,
        city_id: raw.address.city_id,
        postal_code: blankToNull(raw.address.postal_code),
      },
    } as const;

    const request: Observable<unknown> =
      id === null
        ? this.api.createRecord({
            ...base,
            password: raw.password,
            password_confirmation: raw.password_confirmation,
          } as VendorAdminStaffCreatePayload)
        : this.api.updateRecord(id, {
            ...base,
            ...(raw.password
              ? { password: raw.password, password_confirmation: raw.password_confirmation }
              : {}),
          } as VendorAdminStaffUpdatePayload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'vendorStaff.form.created' : 'vendorStaff.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(
        tap((staff) => {
          if (!staff) {
            this.status.set('not-found');
            return;
          }
          this.patch(staff);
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

  private patch(staff: VendorAdminStaff): void {
    this.form.patchValue({
      name: staff.name,
      email: staff.email ?? '',
      phone: staff.phone ?? '',
      role_id: staff.role_id,
      is_active: staff.is_active,
      is_owner: staff.is_owner,
      profile: {
        preferred_locale: staff.profile?.preferred_locale ?? '',
        bio: staff.profile?.bio ?? '',
        date_of_birth: staff.profile?.date_of_birth ?? '',
        gender: staff.profile?.gender ?? null,
        nationality: staff.profile?.nationality ?? '',
        national_id: staff.profile?.national_id ?? '',
      },
      address: {
        type: staff.address?.type ?? null,
        label: staff.address?.label ?? '',
        phone: staff.address?.phone ?? '',
        address: staff.address?.address ?? '',
        location:
          staff.address?.latitude != null && staff.address?.longitude != null
            ? { latitude: staff.address.latitude, longitude: staff.address.longitude }
            : null,
        country_id: staff.address?.country_id ?? null,
        state_id: staff.address?.state_id ?? null,
        city_id: staff.address?.city_id ?? null,
        postal_code: staff.address?.postal_code ?? '',
      },
    });
    this.form.markAsPristine();
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
