import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { VendorRoleDetail } from '../../models/vendor-role-form.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_ROLE_PERMISSIONS } from '../../vendor-admin.permissions';
import { permissionTypeLabels, permissionTypeVariant } from '../vendor-role-views';

@Component({
  selector: 'app-vendor-role-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    HasPermissionDirective,
    PermissionMatrixComponent,
    StatusChipComponent,
  ],
  styles: `
    .vendor-role-detail__facts { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: var(--appSpace6); margin: 0; }
    .vendor-role-detail__fact { min-inline-size: 0; dt { color: var(--appMutedTextColor); font-size: var(--appTextSmall); font-weight: 400; margin-block-end: var(--appSpace2); } dd { margin: 0; color: var(--appHeadingColor); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; } }
    .vendor-role-detail__permissions-heading { font-family: var(--fontFamily); font-weight: 500; margin-block: var(--appSpace6) var(--appSpace4); }
    .vendor-role-detail__note { margin-block: var(--appSpace5) 0; color: var(--appTextColor); }
    @media (max-width: 575px) { .vendor-role-detail__facts { grid-template-columns: minmax(0, 1fr); } }
  `,
  template: `
    <app-detail-page
      [status]="status()"
      [loadingLabel]="'vendorRoles.detail.loading' | translate"
      [notFoundTitle]="'vendorRoles.detail.notFound.title' | translate"
      [notFoundDescription]="'vendorRoles.detail.notFound.description' | translate"
      [notFoundActionLabel]="'vendorRoles.actions.backToList' | translate"
      [errorTitle]="'vendorRoles.detail.error.title' | translate"
      [errorMessage]="errorMessage() | translate"
      [retryLabel]="'actions.retry' | translate"
      (retry)="reload()"
      (notFoundAction)="backToList()"
    >
      @if (record(); as current) {
        <app-detail-header detailPageHeader [title]="current.name" icon="ri-shield-user-line">
          <ng-container detailHeaderChips>
            <bdi class="app-order-reference" dir="ltr">#{{ current.id }}</bdi>
            <app-status-chip enumName="VendorRolePermissionType"
              [value]="current.permission_type"
              [labelMap]="permissionLabels()"
            />
          </ng-container>

          <ng-container detailHeaderActions>
            <app-action-button
              *appHasPermission="permissions.update"
              variant="secondary"
              icon="ri-pencil-line"
              [testId]="'vendor-role-edit-' + current.id"
              [routerLink]="editLink(current)"
            >
              {{ 'vendorRoles.actions.edit' | translate }}
            </app-action-button>
            <app-action-button
              *appHasPermission="permissions.destroy"
              variant="danger"
              icon="ri-delete-bin-line"
              [testId]="'vendor-role-delete-' + current.id"
              (clicked)="confirmDelete(current)"
            >
              {{ 'vendorRoles.actions.delete' | translate }}
            </app-action-button>
          </ng-container>
        </app-detail-header>
      }
      @if (record(); as current) {
        <app-detail-tabs
          [tabs]="overviewTabs"
          [relatedTabs]="relatedTabs()"
          testId="vendor-role-detail-tabs"
        >
          <ng-template appDetailTabContent="overview">
            <app-entity-card [title]="'vendorRoles.detail.overview' | translate">
          <dl class="vendor-role-detail__facts">
            <div class="vendor-role-detail__fact">
              <dt>{{ 'vendorRoles.form.fields.description' | translate }}</dt>
              <dd><bdi dir="auto">{{ current.description ?? ('vendorRoles.emptyValue' | translate) }}</bdi></dd>
            </div>
            <div class="vendor-role-detail__fact">
              <dt>{{ 'vendorRoles.columns.staffCount' | translate }}</dt>
              <dd>{{ current.admins_count ?? 0 }}</dd>
            </div>
          </dl>

          @if (current.permission_type !== customPermissionType) {
            <p class="vendor-role-detail__note">{{ 'vendorStaff.detail.roleAllAccess' | translate }}</p>
          }
          @if (current.permission_type === customPermissionType && current.permissions?.length) {
            <h6 class="vendor-role-detail__permissions-heading">{{ 'vendorRoles.detail.permissions' | translate }}</h6>
            <!--
              The same matrix the role form renders, locked read-only: the raw
              backend keys are untranslated and unreadable on their own, and
              the catalogue is what carries their human labels and grouping.
            -->
            <app-permission-matrix
              [groups]="permissionGroups()"
              [selectedKeys]="current.permissions"
              [selectAllLabel]="'vendorRoles.form.permissionMatrix.selectAll' | translate"
              [unknownGroupLabel]="'vendorRoles.form.permissionMatrix.unknown' | translate"
              [readOnly]="true"
            />
          }
          </app-entity-card>
          </ng-template>

          <!--
            The related "Staff" tab is appended by app-detail-tabs from
            relatedTabs() — a server-filtered staff list scoped to this role
            (and, behind it, to this vendor).
          -->
        </app-detail-tabs>
      }
    </app-detail-page>
  `,
})
export class VendorRoleDetailComponent {
  private readonly api = inject(VendorRolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = VENDOR_ROLE_PERMISSIONS;
  readonly customPermissionType = VendorRolePermissionType.CUSTOM;

  /** The static Overview tab; the related Staff tab is appended from `relatedTabs()`. */
  readonly overviewTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<VendorRoleDetail | null>(null);
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);

  readonly permissionLabels = translatedComputed(() => permissionTypeLabels(this.i18n));
  readonly permissionVariant = permissionTypeVariant;

  /**
   * The staff assigned this role — a server-filtered list tab
   * (`VendorAdminFilter::roleId()` inside the forced vendor scope), appended
   * by `app-detail-tabs` after the Overview tab.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('vendorRole', this.record()?.id));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.roleId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.roleId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/vendor-roles']);
  }

  editLink(record: VendorRoleDetail): (string | number)[] {
    return ['/vendor-roles', record.id, 'edit'];
  }

  confirmDelete(record: VendorRoleDetail): void {
    this.confirm.run(
      {
        title: 'vendorRoles.delete.title',
        body: 'vendorRoles.delete.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'vendorRoles.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(record.id),
      {
        success: 'vendorRoles.delete.success',
        onSuccess: () => this.backToList(),
        onError: (error) => {
          if (error.statusCode === 404) {
            this.toast.info('vendorRoles.delete.notFound');
            this.status.set('not-found');
            this.record.set(null);
            return true;
          }
          if (error.statusCode === 422 && (record.admins_count ?? 0) > 0) {
            this.toast.error('vendorRoles.delete.errors.hasAssignedStaff');
            return true;
          }
          return false;
        },
      },
    );
  }

  private load(id: number): void {
    this.status.set('loading');

    // The catalogue only supplies labels and grouping for the matrix, so a
    // failure degrades to the raw-key fallback panel instead of toasting or
    // failing the page (CODING-STANDARDS: lookups degrade gracefully).
    this.permissionsApi
      .groups()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => this.permissionGroups.set(groups),
        error: () => this.permissionGroups.set([]),
      });

    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(role);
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
