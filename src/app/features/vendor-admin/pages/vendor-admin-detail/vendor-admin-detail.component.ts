import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { VendorAdminStaff } from '../../models/vendor-admin-staff.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VENDOR_ROLE_PERMISSIONS, VENDOR_STAFF_PERMISSIONS } from '../../vendor-admin.permissions';
import { activeStatusLabels, activeStatusVariant } from '../vendor-admin-views';

/**
 * One staff member: a quiet header, profile/address/account facts, and the
 * assigned role with its read-only permission grant.
 *
 * **Write actions preserved** (unlike the admin, the vendor owns these
 * records): toggle active, edit (route) and delete, each behind its own
 * permission key and the shared confirm dialog. There is no restore action —
 * the vendor surface has no restore-account route.
 */
@Component({
  selector: 'app-vendor-admin-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    DetailSectionComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    PermissionMatrixComponent,
    RelativeDateComponent,
    StatusChipComponent,
  ],
  templateUrl: './vendor-admin-detail.component.html',
  styleUrl: './vendor-admin-detail.component.scss',
})
export class VendorAdminDetailComponent {
  private readonly api = inject(VendorAdminsApiService);
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessionStore);
  private readonly permissionService = inject(PermissionService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissions = VENDOR_STAFF_PERMISSIONS;
  readonly allPermissionType = VendorRolePermissionType.ALL;

  private readonly detail = createDetailPage<VendorAdminStaff>({
    route: this.route,
    fetch: (id) => this.api.showRecord(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;
  readonly canTransfer = computed(() => {
    const actor = this.session.vendorAdmin();
    const target = this.record();
    return !!(actor?.is_owner && target?.is_active && actor.id !== target.id
      && [this.permissions.show, this.permissions.create, this.permissions.update, VENDOR_ROLE_PERMISSIONS.show]
        .every((permission) => this.permissionService.has(target.role, permission)));
  });

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly statusVariant = activeStatusVariant;
  readonly dash = translatedComputed(() => this.i18n.instant('vendorStaff.emptyValue'));

  /**
   * The catalogue only supplies labels and grouping for the permission
   * matrix, so a failure degrades to the raw-key fallback panel instead of
   * failing the page (lookups degrade gracefully).
   */
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);

  constructor() {
    this.permissionsApi
      .groups()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => this.permissionGroups.set(groups),
        error: () => this.permissionGroups.set([]),
      });
  }

  readonly tabs = computed<readonly { id: string; labelKey: string; icon: string }[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ]);

  /** The role's grant, when the embed carries it (custom roles with keys). */
  readonly rolePermissions = computed<readonly string[] | null>(
    () => this.record()?.role?.permissions ?? null,
  );

  readonly isAllAccessRole = computed(
    () => this.record()?.role?.permission_type === this.allPermissionType,
  );

  backToList(): void {
    void this.router.navigate(['/vendor-staff']);
  }

  editLink(record: VendorAdminStaff): (string | number)[] {
    return ['/vendor-staff', record.id, 'edit'];
  }

  confirmTransfer(record: VendorAdminStaff): void {
    if (!this.canTransfer()) return;
    this.confirm.run(
      {
        title: 'vendorStaff.transfer.title',
        body: 'vendorStaff.transfer.prompt',
        bodyParams: { name: record.name },
        confirmLabel: 'vendorStaff.transfer.action',
        destructive: true,
      },
      () => this.api.transferOwnership(record.id),
      {
        success: 'vendorStaff.transfer.success',
        onSuccess: () => this.auth.closeSessionAndRedirect(),
      },
    );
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
        success: record.is_active ? 'vendorStaff.deactivate.success' : 'vendorStaff.activate.success',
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
            this.detail.markNotFound();
            return true;
          }
          return false;
        },
      },
    );
  }

  emptyValue(): string {
    return this.i18n.instant('vendorStaff.emptyValue');
  }
}
