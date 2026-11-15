import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { PageStatus } from '@shared/utils/page-status';
import { validateVendorLogo } from '@shared/validators/vendor.validators';
import { VendorProfile, VendorProfileUpdatePayload } from '../../models/vendor-profile.model';
import { VendorProfileApiService } from '../../services/vendor-profile-api.service';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';

const PHONE_PATTERN = /^\+\d{10,15}$/;

/**
 * Org profile — read and edit on one screen, the same "singleton form" shape
 * as the tenant dashboard's `my-store-profile` (there is exactly one record;
 * a separate read-only stop on the way to the form teaches nothing).
 *
 * `slug` and `email` are **not** rendered as inputs: `UpdateVendorRequest`
 * accepts neither (identity/credential concerns owned elsewhere).
 */
@Component({
  selector: 'app-vendor-profile-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    AvatarFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './profile-tab.component.html',
  styles: `
    :host, .vendor-profile-form { display: block; min-inline-size: 0; max-inline-size: 100%; }
    .vendor-profile-form__contacts {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--appSpace4);
      margin-block-start: var(--appSpace5);
    }
    .vendor-profile-form__contacts > div { inline-size: 100%; min-inline-size: 0; padding: 0; }
    .vendor-profile-form__actions { display: flex; gap: var(--appSpace2); padding-block: var(--appSpace5); }
    @media (max-width: 575px) { .vendor-profile-form__contacts { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class ProfileTabComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorProfileApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionKeys = VENDOR_PROFILE_PERMISSIONS;
  readonly validateLogo = validateVendorLogo;

  readonly dirtyChange = output<boolean>();
  /**
   * A successful save changed the store name, logo or contact details the
   * shell's header is showing. `PUT /vendors/me` answers a message-only
   * envelope, so the header cannot be patched from the response — it has to
   * re-fetch, and this is the signal to do it.
   */
  readonly saved = output<void>();

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly profile = signal<VendorProfile | null>(null);
  readonly logoFile = signal<File | null>(null);
  readonly logoError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly currentImageUrl = computed(() => this.profile()?.logo_url ?? null);

  readonly locales = computed<readonly TranslatableLocale[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { code: 'en', label: this.i18n.instant('vendorProfile.form.locales.en'), dir: 'ltr' },
      { code: 'ar', label: this.i18n.instant('vendorProfile.form.locales.ar'), dir: 'rtl' },
    ];
  });

  readonly fields = computed<readonly TranslatableInputField[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        controlName: 'name',
        label: this.i18n.instant('vendorProfile.form.fields.name'),
        required: true,
      },
      {
        controlName: 'description',
        label: this.i18n.instant('vendorProfile.form.fields.description'),
        multiline: true,
        rows: 4,
      },
    ];
  });

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', Validators.maxLength(5000)],
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', Validators.maxLength(5000)],
    }),
    phone: ['', [Validators.pattern(PHONE_PATTERN), Validators.maxLength(255)]],
    website: ['', [Validators.maxLength(255)]],
  });

  constructor() {
    this.load();

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.emitDirty();
    });
  }

  reload(): void {
    this.load();
  }

  onLogoFile(file: File | null): void {
    this.logoFile.set(file);
    this.emitDirty();
  }

  onLogoValidation(message: string | null): void {
    this.logoError.set(message);
  }

  error(controlName: 'phone' | 'website'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (this.logoError() || !this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorProfileUpdatePayload = {
      en: { name: raw.en.name, description: raw.en.description || null },
      ar: { name: raw.ar.name, description: raw.ar.description || null },
      phone: raw.phone.trim() || null,
      website: raw.website.trim() || null,
    };

    const file = this.logoFile();
    const request = file ? this.api.update(toFormData(payload, file)) : this.api.update(payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.logoFile.set(null);
        this.toast.success('vendorProfile.form.updated');
        this.load();
        this.saved.emit();
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .show()
      .pipe(
        tap((profile) => {
          if (!profile) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.profile.set(profile);
          this.patch(profile);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(profile: VendorProfile): void {
    this.form.reset({
      en: {
        name: translationField(profile, 'en', 'name') ?? profile.name ?? '',
        description: translationField(profile, 'en', 'description') ?? '',
      },
      ar: {
        name: translationField(profile, 'ar', 'name') ?? profile.name ?? '',
        description: translationField(profile, 'ar', 'description') ?? '',
      },
      phone: profile.phone ?? '',
      website: profile.website ?? '',
    });
    this.form.markAsPristine();
    this.emitDirty();
  }

  private emitDirty(): void {
    this.dirtyChange.emit(this.form.dirty || this.logoFile() !== null);
  }
}

function translationField(
  profile: VendorProfile,
  locale: 'en' | 'ar',
  field: 'name' | 'description',
): string | null {
  return profile.translations?.find((row) => row.locale === locale)?.[field] ?? null;
}

/** A logo makes the update multipart; the service adds the `_method` override. */
function toFormData(payload: VendorProfileUpdatePayload, file: File): FormData {
  const body = new FormData();
  body.append('en[name]', payload.en.name);
  body.append('ar[name]', payload.ar.name);
  if (payload.en.description) {
    body.append('en[description]', payload.en.description);
  }
  if (payload.ar.description) {
    body.append('ar[description]', payload.ar.description);
  }
  if (payload.phone) {
    body.append('phone', payload.phone);
  }
  if (payload.website) {
    body.append('website', payload.website);
  }
  body.append('logo', file);
  return body;
}
