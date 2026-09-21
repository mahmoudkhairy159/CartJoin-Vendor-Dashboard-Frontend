import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorAdminStaff } from '../../models/vendor-admin-staff.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VENDOR_STAFF_PERMISSIONS } from '../../vendor-admin.permissions';
import { activeStatusLabels, activeStatusVariant } from '../vendor-admin-views';

@Component({
  selector: 'app-vendor-admin-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  template: `
    <app-detail-page
      [status]="status()"
      [loadingLabel]="'vendorStaff.detail.loading' | translate"
      [notFoundTitle]="'vendorStaff.detail.notFound.title' | translate"
      [notFoundDescription]="'vendorStaff.detail.notFound.description' | translate"
      [notFoundActionLabel]="'vendorStaff.actions.backToList' | translate"
      [errorTitle]="'vendorStaff.detail.error.title' | translate"
      [errorMessage]="errorMessage() | translate"
      [retryLabel]="'actions.retry' | translate"
      (retry)="reload()"
      (notFoundAction)="backToList()"
    >
      @if (record(); as current) {
        <app-detail-header
          detailPageHeader
          [title]="current.name"
          [subtitle]="current.email"
          icon="ri-user-line"
        >
          <ng-container detailHeaderChips>
            <app-status-chip
              [value]="current.is_active ? 1 : 0"
              [labelMap]="statusLabels()"
              [variant]="statusVariant(current.is_active)"
            />
            @if (current.is_owner) {
              <app-status-chip
                value="owner"
                [labelMap]="{ owner: ('vendorStaff.detail.owner' | translate) }"
                variant="neutral"
                [outline]="true"
              />
            }
          </ng-container>

          <ng-container detailHeaderActions>
            <app-action-button
              *appHasPermission="permissions.update"
              variant="secondary"
              icon="ri-toggle-line"
              [testId]="'vendor-staff-toggle-' + current.id"
              (clicked)="confirmToggleActive(current)"
            >
              {{
                (current.is_active
                  ? 'vendorStaff.actions.deactivate'
                  : 'vendorStaff.actions.activate'
                ) | translate
              }}
            </app-action-button>
            <app-action-button
              *appHasPermission="permissions.update"
              variant="secondary"
              icon="ri-pencil-line"
              [testId]="'vendor-staff-edit-' + current.id"
              [routerLink]="editLink(current)"
            >
              {{ 'vendorStaff.actions.edit' | translate }}
            </app-action-button>
            <app-action-button
              *appHasPermission="permissions.destroy"
              variant="danger"
              icon="ri-delete-bin-line"
              [testId]="'vendor-staff-delete-' + current.id"
              (clicked)="confirmDelete(current)"
            >
              {{ 'vendorStaff.actions.delete' | translate }}
            </app-action-button>
          </ng-container>
        </app-detail-header>
      }
      @if (record(); as current) {
        <app-entity-card [title]="'vendorStaff.detail.overview' | translate">
          <dl class="entity-detail__facts">
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-shield-user-line" aria-hidden="true"></i
                >{{ 'vendorStaff.columns.role' | translate }}
              </dt>
              <dd>
                <app-entity-link type="vendorRole" [id]="current.role_id">{{
                  current.role?.name ?? dash()
                }}</app-entity-link>
              </dd>
            </div>
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-earth-line" aria-hidden="true"></i
                >{{ 'vendorStaff.form.fields.nationality' | translate }}
              </dt>
              <dd>{{ current.profile?.nationality ?? dash() }}</dd>
            </div>
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-cake-2-line" aria-hidden="true"></i
                >{{ 'vendorStaff.form.fields.dateOfBirth' | translate }}
              </dt>
              <dd>
                <bdi dir="ltr">{{ current.profile?.date_of_birth ?? dash() }}</bdi>
              </dd>
            </div>
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-map-pin-line" aria-hidden="true"></i
                >{{ 'vendorStaff.form.fields.addressLine' | translate }}
              </dt>
              <dd>
                <bdi dir="auto">{{ current.address?.address ?? dash() }}</bdi>
              </dd>
            </div>
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-phone-line" aria-hidden="true"></i
                >{{ 'vendorStaff.form.fields.addressPhone' | translate }}
              </dt>
              <dd>
                <bdi dir="ltr">{{ current.address?.phone ?? dash() }}</bdi>
              </dd>
            </div>
            <div class="entity-detail__fact">
              <dt>
                <i class="ri-calendar-line" aria-hidden="true"></i
                >{{ 'vendorStaff.detail.createdAt' | translate }}
              </dt>
              <dd>
                <bdi dir="ltr">{{ current.created_at | localDateTime }}</bdi>
              </dd>
            </div>
          </dl>
        </app-entity-card>
      }
    </app-detail-page>
  `,
})
export class VendorAdminDetailComponent {
  private readonly api = inject(VendorAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = VENDOR_STAFF_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<VendorAdminStaff | null>(null);
  readonly staffId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly statusVariant = activeStatusVariant;
  readonly dash = translatedComputed(() => this.i18n.instant('vendorStaff.emptyValue'));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.staffId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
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

  editLink(record: VendorAdminStaff): (string | number)[] {
    return ['/vendor-staff', record.id, 'edit'];
  }

  confirmToggleActive(record: VendorAdminStaff): void {
    this.confirm.run(
      {
        title: record.is_active ? 'vendorStaff.deactivate.title' : 'vendorStaff.activate.title',
        body: record.is_active ? 'vendorStaff.deactivate.prompt' : 'vendorStaff.activate.prompt',
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: record.is_active
          ? 'vendorStaff.actions.deactivate'
          : 'vendorStaff.actions.activate',
      },
      () => this.api.toggleActive(record.id),
      {
        success: record.is_active
          ? 'vendorStaff.deactivate.success'
          : 'vendorStaff.activate.success',
        onSuccess: () => this.reload(),
      },
    );
  }

  confirmDelete(record: VendorAdminStaff): void {
    this.confirm.run(
      {
        title: 'vendorStaff.delete.title',
        body: 'vendorStaff.delete.prompt',
        bodyParams: { name: record.name ?? `#${record.id}` },
        confirmLabel: 'vendorStaff.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'vendorStaff.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('vendorStaff.delete.notFound');
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          return false;
        },
      },
    );
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (staff) => {
          if (!staff) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(staff);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }
}
