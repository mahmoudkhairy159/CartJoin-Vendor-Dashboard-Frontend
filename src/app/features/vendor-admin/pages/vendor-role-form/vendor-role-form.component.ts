import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { PermissionKey } from '@core/authorization/permission-keys';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { VendorRoleDetail, VendorRolePayload } from '../../models/vendor-role-form.model';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_ROLE_PERMISSIONS } from '../../vendor-admin.permissions';

/**
 * Create/edit one vendor role. Mirrors the tenant dashboard's
 * `tenant-role-form.component.ts` wiring of `<app-permission-matrix>`:
 * fetch the catalogue (`GET /permissions`) alongside the role itself, render
 * the matrix only when `permission_type === 'custom'`, and clear the
 * `permissions` validator entirely when `'all'` is selected so an
 * accidentally-populated selection from a prior edit never gets sent.
 *
 * `permission_type`'s wire values are lowercase strings (`'all'`/`'custom'`)
 * — see the hand-corrected `VendorRolePermissionType` enum.
 */
@Component({
  selector: 'app-vendor-role-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatRadioModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    PermissionMatrixComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './vendor-role-form.component.html',
  styleUrl: './vendor-role-form.component.scss',
})
export class VendorRoleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorRolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = VENDOR_ROLE_PERMISSIONS;
  readonly permissionType = VendorRolePermissionType;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly roleId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly catalogueGroups = signal<readonly PermissionGroupView[]>([]);

  readonly isCreateMode = computed(() => this.roleId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'vendorRoles.form.createTitle' : 'vendorRoles.form.editTitle',
  );
  /**
   * A `FormControl`'s value is not a signal, so the previous
   * `computed(() => …permission_type.value === 'custom')` had no dependency to
   * invalidate on: it cached `false` from the first render and the matrix
   * never appeared — not on selecting "custom", not when editing a role that
   * already was. Driven off the control's stream instead, like
   * `report-view.component.ts` does for its range.
   */
  readonly isCustom = computed(
    () => this.permissionTypeValue() === VendorRolePermissionType.CUSTOM,
  );

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('vendorRoles.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('vendorRoles.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('vendorRoles.form.fields.name'),
      required: true,
    },
    {
      controlName: 'description',
      label: this.i18n.instant('vendorRoles.form.fields.description'),
      multiline: true,
      rows: 3,
    },
  ]);

  // Store/UpdateVendorRoleRequest, per supported locale:
  //   `<locale>.name`        => required|string|max:255
  //   `<locale>.description` => nullable|string|max:5000|min:3
  // `minLength` skips empty values, so it stays compatible with `nullable`.
  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: this.fb.control<string>('', [
        Validators.minLength(3),
        Validators.maxLength(5000),
      ]),
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: this.fb.control<string>('', [
        Validators.minLength(3),
        Validators.maxLength(5000),
      ]),
    }),
    permission_type: this.fb.control<VendorRolePermissionType>(VendorRolePermissionType.ALL),
    permissions: this.fb.control<PermissionKey[]>([]),
  });

  private readonly permissionTypeValue = toSignal(this.form.controls.permission_type.valueChanges, {
    initialValue: this.form.controls.permission_type.value,
  });

  constructor() {
    // Selecting 'all' clears the selection outright — a stale custom list must
    // never ride along with an 'all' payload. The validator follows
    // `permissions => array|required_if:permission_type,custom`, so it exists
    // only while the matrix is the thing being submitted.
    this.form.controls.permission_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        const permissions = this.form.controls.permissions;
        if (value === VendorRolePermissionType.ALL) {
          permissions.clearValidators();
          permissions.setValue([]);
        } else {
          permissions.setValidators(Validators.required);
        }
        permissions.updateValueAndValidity();
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.roleId.set(id);
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /**
   * "This field is required" reads wrong for an accordion of checkboxes, so
   * the `required_if` case gets its own wording; anything else (including a
   * mapped 422 on `permissions` or `permissions.*`) falls through to the
   * shared resolver.
   */
  permissionsError(): string | null {
    const control = this.form.controls.permissions;
    if ((control.touched || control.dirty) && control.hasError('required')) {
      return 'vendorRoles.form.errors.permissionsRequired';
    }
    return fieldError(control);
  }

  onPermissionsChange(keys: readonly string[]): void {
    this.form.controls.permissions.setValue(keys as PermissionKey[]);
    this.form.controls.permissions.markAsDirty();
  }

  reload(): void {
    this.load(this.roleId());
  }

  backToList(): void {
    void this.router.navigate(['/vendor-roles']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorRolePayload = {
      en: { name: raw.en.name.trim(), description: blankToNull(raw.en.description) },
      ar: { name: raw.ar.name.trim(), description: blankToNull(raw.ar.description) },
      permission_type: raw.permission_type,
      ...(raw.permission_type === VendorRolePermissionType.CUSTOM
        ? { permissions: raw.permissions }
        : {}),
    };

    const id = this.roleId();
    const request: Observable<unknown> =
      id === null ? this.api.createRecord(payload) : this.api.updateRecord(id, payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'vendorRoles.form.created' : 'vendorRoles.form.updated');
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

  private load(id: number | null): void {
    this.status.set('loading');

    forkJoin({
      groups: this.permissionsApi.groups(),
      role: id === null ? of(null) : this.api.showRecord(id),
    })
      .pipe(
        tap(({ groups, role }) => {
          this.catalogueGroups.set(groups);

          if (id === null) {
            this.status.set('ready');
            return;
          }

          if (!role) {
            this.status.set('not-found');
            return;
          }

          this.patch(role);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(role: VendorRoleDetail): void {
    this.form.patchValue({
      en: {
        name: translationField(role.translations, 'en', 'name') || role.name,
        description: translationField(role.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(role.translations, 'ar', 'name'),
        description: translationField(role.translations, 'ar', 'description'),
      },
      permission_type: role.permission_type,
      permissions: role.permissions ?? [],
    });
    this.form.markAsPristine();
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
