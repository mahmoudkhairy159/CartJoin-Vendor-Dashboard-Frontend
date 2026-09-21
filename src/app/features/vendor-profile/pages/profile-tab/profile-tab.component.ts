import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError } from '@shared/forms/form-errors';
import { PageStatus } from '@shared/utils/page-status';
import {
  VENDOR_TEXT_MAX_LENGTH,
  validateVendorLogo,
  vendorNameValidators,
  vendorPhoneValidators,
  vendorWebsiteValidators,
} from '@shared/validators/vendor.validators';
import { VendorProfile, VendorProfileUpdatePayload } from '../../models/vendor-profile.model';
import { VendorProfileApiService } from '../../services/vendor-profile-api.service';
import { vendorProfileErrorMessage } from '../../vendor-profile-errors';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';

/**
 * `UpdateVendorRequest` (vendor guard) — per-locale `description` is
 * `['nullable','string','max:5000']`. The `name` cap (`max:255`) and the
 * `phone`/`website` rules live in `vendor.validators.ts`, shared with the
 * admin-side vendor forms that validate the same requests.
 */
const DESCRIPTION_MAX_LENGTH = 5000;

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
  styleUrl: './profile-tab.component.scss',
})
export class ProfileTabComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorProfileApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionKeys = VENDOR_PROFILE_PERMISSIONS;
  readonly validateLogo = validateVendorLogo;
  /**
   * Mirrored onto the phone/website inputs so the `max:255` cap is enforced at
   * the keyboard, not only on submit. The translatable name/description fields
   * are rendered by `app-translatable-input`, which takes no length input —
   * their caps stay with the validators.
   */
  readonly textMaxLength = VENDOR_TEXT_MAX_LENGTH;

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

  /**
   * `phone` and `website` go through the shared vendor validators rather than
   * a pattern declared here. They encode the same two rules
   * (`regex:/^\+\d{10,15}$/` and `url`) that all three vendor requests carry,
   * and they report `e164` / `url` instead of a bare `pattern` — so the field
   * says "use + followed by 10 to 15 digits" rather than "use the required
   * format". The `url` half was missing entirely before: the rule was only
   * discoverable by saving and reading the 422 back.
   */
  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', vendorNameValidators()],
      description: ['', Validators.maxLength(DESCRIPTION_MAX_LENGTH)],
    }),
    ar: this.fb.group({
      name: ['', vendorNameValidators()],
      description: ['', Validators.maxLength(DESCRIPTION_MAX_LENGTH)],
    }),
    phone: ['', vendorPhoneValidators()],
    website: ['', vendorWebsiteValidators()],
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
      // A required `ar.name` lives inside an unselected locale tab, so a
      // failed submit could leave the page looking unchanged. `app-translatable-input`
      // brings the offending locale forward; this moves focus to the field it
      // landed on, which may equally be `phone` or `website` below it.
      this.focusFirstInvalid();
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
        this.submitState.fail(error, {
          form: this.form,
          // The per-locale 422 keys (`en.name`, `ar.description`) are already
          // dotted paths into this form, so `form.get()` resolves them with no
          // aliasing. `logo` has no control — client-side `validateVendorLogo`
          // owns it — so a server-side rejection of the image falls through to
          // the form-level summary, which is where it belongs.
          //
          // `VendorController::update()` answers 500 with
          // `"Failed to update vendor profile"` for *any* service failure,
          // which is more useful than the generic server copy.
          statusMessages: { 500: 'vendorProfile.form.errors.saveFailed' },
          defaultMessage: 'errors.generic',
        }),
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
          this.errorMessage.set(vendorProfileErrorMessage(error));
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

  /**
   * Deferred a frame: `translatable-input` switches locale tabs in its own
   * `ngDoCheck`, and the control to focus does not exist in the DOM until the
   * newly selected tab body has been stamped.
   */
  private focusFirstInvalid(): void {
    const host = this.host.nativeElement;
    setTimeout(() => focusFirstInvalidControl(this.form, host));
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
