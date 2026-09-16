import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import {
  TypeToConfirmDialogComponent,
  TypeToConfirmDialogData,
} from '@shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  currentAdminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

/**
 * The signed-in vendor admin's own account settings: change password and a
 * danger-zone account-deletion action. Kept deliberately minimal per the
 * Phase 1 plan §2.5/§6 — no profile-edit form, avatar, or devices list,
 * unlike the tenant dashboard's richer `features/profile` (the vendor guard
 * offers far less on this surface, and Phase 1 does not need more).
 */
@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe, MatButtonModule, MatCardModule, PasswordFieldComponent],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5 class="mb-0">{{ 'accountSettings.title' | translate }}</h5>
      </mat-card-header>

      <mat-card-content>
        <form autocomplete="off" [formGroup]="form" (ngSubmit)="submit()">
          <h5 class="fw-semibold mb-8">{{ 'accountSettings.changePassword.title' | translate }}</h5>

          @if (message(); as summary) {
            <div
              class="alert"
              [class.alert-success]="succeeded()"
              [class.alert-danger]="!succeeded()"
              role="alert"
            >
              <i
                [class]="succeeded() ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'"
                aria-hidden="true"
              ></i>
              {{ summary | translate }}
            </div>
          }

          <div class="row mt-20">
            <div class="col-lg-6 col-md-6 col-sm-6">
              <app-password-field
                formControlName="old_password"
                [label]="'accountSettings.changePassword.current' | translate"
                [hint]="'accountSettings.changePassword.placeholders.current' | translate"
                [error]="oldPasswordError()"
                [required]="true"
                autocomplete="current-password"
                appearance="fill"
              />
            </div>

            <div class="col-lg-6 col-md-6 col-sm-6">
              <app-password-field
                formControlName="password"
                [label]="'accountSettings.changePassword.next' | translate"
                [hint]="'accountSettings.changePassword.placeholders.next' | translate"
                [confirmation]="form.controls.password_confirmation.value"
                [error]="fieldError('password')"
                [showPolicy]="true"
                [required]="true"
                autocomplete="new-password"
                appearance="fill"
              />
            </div>

            <div class="col-lg-12 col-md-12 col-sm-12">
              <app-password-field
                formControlName="password_confirmation"
                [label]="'accountSettings.changePassword.confirmation' | translate"
                [hint]="'accountSettings.changePassword.placeholders.confirmation' | translate"
                [error]="fieldError('password_confirmation')"
                [required]="true"
                autocomplete="new-password"
                appearance="fill"
              />
            </div>
          </div>

          <button
            mat-raised-button
            class="tagus fw-semibold"
            type="submit"
            [disabled]="busy()"
            [attr.aria-busy]="busy()"
          >
            {{
              (busy() ? 'accountSettings.changePassword.submitting' : 'accountSettings.changePassword.submit')
                | translate
            }}
          </button>
        </form>

        <div class="mt-30 pt-25 border-top">
          <h5 class="fw-semibold mb-8 danger-color">{{ 'accountSettings.dangerZone.title' | translate }}</h5>
          <p class="muted-color">{{ 'accountSettings.dangerZone.body' | translate }}</p>
          <button mat-stroked-button color="warn" type="button" (click)="deleteAccount()">
            {{ 'accountSettings.dangerZone.deleteAccount' | translate }}
          </button>
        </div>
      </mat-card-content>
    </mat-card>
  `,
})
export class SettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly message = this.submitState.formError;
  readonly busy = this.submitState.busy;
  /** The banner doubles as the success notice once the password is changed. */
  readonly succeeded = computed(() => this.message() === 'accountSettings.changePassword.changed');
  readonly form = this.fb.group({
    old_password: ['', currentAdminPasswordValidators()],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.succeeded();
  }

  submit(): void {
    this.form.controls.password.updateValueAndValidity();
    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    this.profileApi.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.reset();
        this.submitState.setFormError('accountSettings.changePassword.changed');
      },
      error: (error: ApiError) => {
        this.present(error);
      },
    });
  }

  deleteAccount(): void {
    const email = this.session.vendorAdmin()?.email;
    if (!email) {
      return;
    }

    this.dialog
      .open<TypeToConfirmDialogComponent, TypeToConfirmDialogData, boolean>(
        TypeToConfirmDialogComponent,
        {
          data: {
            title: 'accountSettings.dangerZone.confirmTitle',
            prompt: 'accountSettings.dangerZone.confirmPrompt',
            expectedValue: email,
            confirmLabel: 'accountSettings.dangerZone.deleteAccount',
          },
        },
      )
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.profileApi.deleteAccount().subscribe({
            error: (error: ApiError) => this.submitState.setFormError(error.message),
          });
        }
      });
  }

  private present(error: ApiError): void {
    // 401 here means the *current* password was wrong, not an expired session —
    // the interceptor deliberately leaves this endpoint alone.
    if (error.statusCode === 401) {
      this.submitState.finish();
      setControlApiError(this.form.controls.old_password, 'accountSettings.changePassword.currentIncorrect');
      return;
    }

    this.submitState.fail(error, {
      form: this.form,
      validationSummary: error.message,
      defaultMessage: 'errors.generic',
    });
  }

  oldPasswordError(): string | null {
    return fieldError(this.form.controls.old_password);
  }

  fieldError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], {
      passwordPolicy: 'auth.recovery.reset.policyRejected',
    });
  }
}
