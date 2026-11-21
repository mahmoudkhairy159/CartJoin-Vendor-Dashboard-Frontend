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
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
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
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    PasswordFieldComponent,
  ],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5 class="mb-0">{{ 'accountSettings.title' | translate }}</h5>
      </mat-card-header>

      <mat-card-content class="account-settings">
        <form autocomplete="off" [formGroup]="form" (ngSubmit)="submit()">
          <h5 class="fw-semibold mb-8">{{ 'accountSettings.changePassword.title' | translate }}</h5>
          <p class="muted-color">{{ 'accountSettings.changePassword.lede' | translate }}</p>

          @if (message(); as summary) {
            <!--
              autofocus is off deliberately: this form already moves focus to
              the first invalid control on a client-side failure, and a danger
              alert's default self-focus would immediately take it back.
            -->
            <app-alert
              [tone]="succeeded() ? 'success' : 'danger'"
              [autofocus]="false"
              data-testid="account-settings-summary"
            >
              {{ summary | translate }}
            </app-alert>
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

          <app-action-button variant="primary" type="submit" [loading]="busy()">
            {{
              (busy()
                ? 'accountSettings.changePassword.submitting'
                : 'accountSettings.changePassword.submit'
              ) | translate
            }}
          </app-action-button>
        </form>

        <!--
          A section with its rule in the stylesheet, rather than the
          mt-30/pt-25/border-top utilities that used to sit here: the two
          groups on this card were held apart by spacing picked for this one
          spot instead of by the page's own rhythm.
        -->
        <section class="account-settings__danger">
          <h5 class="fw-semibold mb-8 danger-color">
            {{ 'accountSettings.dangerZone.title' | translate }}
          </h5>
          <p class="muted-color">{{ 'accountSettings.dangerZone.body' | translate }}</p>
          <app-action-button
            variant="danger"
            [loading]="deleting()"
            testId="delete-account"
            (clicked)="deleteAccount()"
          >
            {{
              (deleting()
                ? 'accountSettings.dangerZone.deleting'
                : 'accountSettings.dangerZone.deleteAccount'
              ) | translate
            }}
          </app-action-button>
        </section>
      </mat-card-content>
    </mat-card>
  `,
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  /**
   * Success is its own state, not "the error slot happens to hold the success
   * key". The banner still renders one message either way, but the outcome is
   * no longer inferred from a translation-key string comparison.
   */
  private readonly successMessage = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly deleting = signal(false);
  readonly message = computed(() => this.successMessage() ?? this.submitState.formError());
  readonly succeeded = computed(() => this.successMessage() !== null);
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
    this.successMessage.set(null);
    if (!this.submitState.begin(this.form)) {
      if (this.form.invalid) {
        focusFirstInvalidControl(this.form, this.host.nativeElement);
      }
      return;
    }

    this.profileApi
      .changePassword(this.form.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.reset();
          this.submitState.setFormError(null);
          this.successMessage.set('accountSettings.changePassword.changed');
        },
        error: (error: ApiError) => {
          this.present(error);
        },
      });
  }

  deleteAccount(): void {
    const email = this.session.vendorAdmin()?.phone || this.session.vendorAdmin()?.email;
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
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (confirmed) => {
          if (confirmed) {
            this.confirmDeletion();
          }
        },
        error: () => this.deleting.set(false),
      });
  }

  /**
   * The account is gone once this resolves, so the session has to go with it:
   * `/auth/logout` is the app's one sign-out path (the header links it, and it
   * clears the session even when the server call fails — which it will here,
   * the token no longer resolves to an account) and it lands on the login
   * screen. Without this the operator sat on a settings page for an account
   * that no longer existed.
   */
  private confirmDeletion(): void {
    if (this.deleting()) {
      return;
    }
    this.deleting.set(true);

    this.profileApi
      .deleteAccount()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleting.set(false);
          // Clears `dirty`, so the unsaved-changes guard cannot block the
          // redirect away from a page whose account is already deleted.
          this.form.reset();
          this.successMessage.set(null);
          this.submitState.setFormError(null);
          this.toast.success('accountSettings.dangerZone.deleted');
          void this.router.navigateByUrl('/auth/logout');
        },
        error: (error: ApiError) => {
          this.deleting.set(false);
          this.successMessage.set(null);
          this.submitState.setFormError(apiErrorMessage(error));
        },
      });
  }

  private present(error: ApiError): void {
    // 401 here means the *current* password was wrong, not an expired session —
    // the interceptor deliberately leaves this endpoint alone.
    if (error.statusCode === 401) {
      this.submitState.finish();
      setControlApiError(
        this.form.controls.old_password,
        'accountSettings.changePassword.currentIncorrect',
      );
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
