import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { AuthAlertComponent } from '@features/auth/components/auth-alert/auth-alert.component';
import { AuthSubmitButtonComponent } from '@features/auth/components/auth-submit-button/auth-submit-button.component';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
} from '@shared/validators/admin-auth.validators';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';

/**
 * PUBLIC, unauthenticated page — registered under `features/auth/`'s
 * guest-only route area, not behind `authGuard`. `token` is read from the
 * emailed link's query param (never user-typed); there is no `email` field —
 * `AcceptVendorAdminInviteRequest` resolves the invitee's address server-side
 * from the token alone.
 */
@Component({
  selector: 'app-accept-invite',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AuthAlertComponent,
    AuthCardComponent,
    AuthSubmitButtonComponent,
    PasswordFieldComponent,
  ],
  template: `
    <app-auth-card
      [title]="'vendorStaff.acceptInvite.title' | translate"
      [subtitle]="'vendorStaff.acceptInvite.subtitle' | translate"
    >
      @if (!token()) {
        <app-auth-alert tone="danger" [message]="'vendorStaff.acceptInvite.errors.missingToken'" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="busy()">
          <app-auth-alert tone="danger" [message]="formError()" [autofocus]="formError() !== 'validation.summary'" />

          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="accept-invite-name">
              {{ 'vendorStaff.acceptInvite.fields.name' | translate }} <span>*</span>
            </label>
            <input
              id="accept-invite-name"
              class="input-control"
              type="text"
              dir="auto"
              formControlName="name"
              data-testid="accept-invite-name"
              [attr.aria-invalid]="nameError() ? 'true' : null"
              [attr.aria-describedby]="nameError() ? 'accept-invite-name-error' : null"
            />
            @if (nameError(); as message) {
              <p class="app-field-error" id="accept-invite-name-error" role="alert">
                {{ message | translate }}
              </p>
            }
          </div>

          <app-password-field
            formControlName="password"
            [label]="'vendorStaff.acceptInvite.fields.password' | translate"
            [required]="true"
            [showPolicy]="true"
            autocomplete="new-password"
            [error]="passwordError()"
          />

          <app-password-field
            formControlName="password_confirmation"
            [label]="'vendorStaff.acceptInvite.fields.passwordConfirmation' | translate"
            [required]="true"
            autocomplete="new-password"
            [error]="confirmationError()"
          />

          <app-auth-submit-button
            [label]="'vendorStaff.acceptInvite.submit' | translate"
            [busyLabel]="'vendorStaff.acceptInvite.submitting' | translate"
            [busy]="busy()"
          />
        </form>
      }
    </app-auth-card>
  `,
})
export class AcceptInviteComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly token = signal<string | null>(null);

  /**
   * `AcceptVendorAdminInviteRequest`: `name` is `required|string|min:3|max:255`
   * and `password` runs `VendorAdminPasswordRules::rules(required: true,
   * confirmed: true)` — min:8, max:256, one lower + upper + digit + symbol,
   * and equal to the confirmation. `min:8` alone let an all-lowercase password
   * through the client and bounced the invitee at a 422.
   */
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  constructor() {
    this.token.set(this.route.snapshot.queryParamMap.get('token'));
  }

  nameError(): string | null {
    return fieldError(this.form.controls.name);
  }

  passwordError(): string | null {
    return fieldError(this.form.controls.password);
  }

  confirmationError(): string | null {
    return fieldError(this.form.controls.password_confirmation);
  }

  submit(): void {
    const token = this.token();
    if (!token) {
      return;
    }

    // The policy validator reads the confirmation off its sibling, so editing
    // only the confirmation leaves `password`'s verdict stale until asked
    // again (same one-liner as `reset-password.component.ts`).
    this.form.controls.password.updateValueAndValidity();

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();

    this.api
      .acceptInvite({
        token,
        name: raw.name.trim(),
        password: raw.password,
        password_confirmation: raw.password_confirmation,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.toast.success('vendorStaff.acceptInvite.success');
          void this.router.navigate(['/auth/login']);
        },
        error: (error: ApiError) =>
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            statusMessages: { 404: 'vendorStaff.acceptInvite.errors.invalidToken' },
          }),
      });
  }
}
