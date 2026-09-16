import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { VendorAdminInviteCreatePayload } from '../../models/vendor-admin-invite.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';

/**
 * Email + role picker, submitted through `POST /vendor-staff/invites`. The
 * second staff-creation entry point (alongside the direct-create-with-password
 * form): no name/password here, both are supplied by the invitee on
 * `pages/accept-invite`.
 */
@Component({
  selector: 'app-vendor-admin-invite-dialog',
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
    EntitySelectComponent,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ 'vendorStaff.invites.form.title' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="close()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <form [formGroup]="form" (ngSubmit)="submit()">
        <div mat-dialog-content>
          @if (formError(); as summary) {
            <p class="app-field-error" role="alert">{{ summary | translate }}</p>
          }

          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="invite-email">
              {{ 'vendorStaff.invites.form.email' | translate }}
            </label>
            <input
              id="invite-email"
              class="input-control"
              type="email"
              dir="ltr"
              formControlName="email"
              data-testid="invite-email"
            />
            @if (error('email'); as message) {
              <p class="app-field-error" role="alert">{{ message | translate }}</p>
            }
          </div>

          <app-entity-select
            formControlName="role_id"
            [label]="'vendorStaff.invites.form.role' | translate"
            [placeholder]="'filters.selectPlaceholder' | translate"
            [source]="roleSource"
          />
        </div>

        <mat-dialog-actions align="end">
          <button mat-flat-button class="gray" type="button" (click)="close()">
            {{ 'actions.cancel' | translate }}
          </button>
          <button mat-flat-button class="tagus" type="submit" [disabled]="busy()">
            {{ 'vendorStaff.invites.form.submit' | translate }}
          </button>
        </mat-dialog-actions>
      </form>
    </div>
  `,
})
export class VendorAdminInviteDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(VendorAdminsApiService);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly dialogRef = inject(MatDialogRef<VendorAdminInviteDialogComponent, boolean>);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly roleSource = (query: { search?: string }) => this.rolesApi.listDropdown(query.search);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    role_id: this.fb.control<number | null>(null),
  });

  error(controlName: 'email'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: VendorAdminInviteCreatePayload = {
      email: raw.email.trim(),
      role_id: raw.role_id,
    };

    this.api
      .invite(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.toast.success('vendorStaff.invites.form.success');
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
