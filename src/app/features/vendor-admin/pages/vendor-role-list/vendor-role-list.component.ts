import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { VendorRoleDetail } from '../../models/vendor-role-form.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ToastService } from '@core/notifications/toast.service';
import { MatDialog } from '@angular/material/dialog';
import { filter, switchMap } from 'rxjs';
import { ListPageController } from '@shared/utils/list-page';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_ROLE_PERMISSIONS } from '../../vendor-admin.permissions';
import {
  permissionTypeLabels,
  permissionTypeVariant,
  vendorRoleColumns,
} from '../vendor-role-views';

@Component({
  selector: 'app-vendor-role-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    FilterBarComponent,
    HasPermissionDirective,
    ListPageComponent,
    StatusChipComponent,
  ],
  template: `
    <app-entity-card
      [title]="'vendorRoles.list.title' | translate"
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center vendor-role-list__toolbar">
        <app-filter-bar
          [searchLabel]="'nav.searchPlaceholder' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [filters]="[]"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />
        <app-action-button
          *appHasPermission="permissionsMap.create"
          variant="primary"
          icon="ri-add-fill"
          testId="create-vendor-role"
          (clicked)="create()"
        >
          {{ 'vendorRoles.actions.create' | translate }}
        </app-action-button>
      </div>

      <app-list-page
        [status]="status()"
        [hasData]="!!page()"
        [hasItems]="(page()?.items?.length ?? 0) > 0"
        [isFiltered]="isFiltered()"
        [loadingLabel]="'vendorRoles.list.loading' | translate"
        [errorTitle]="'vendorRoles.list.error.title' | translate"
        [errorMessage]="errorMessage() | translate"
        [retryLabel]="'actions.retry' | translate"
        filteredEmptyTestId="vendor-roles-filtered-empty"
        [filteredEmptyTitle]="'vendorRoles.list.filteredEmpty.title' | translate"
        [filteredEmptyDescription]="'vendorRoles.list.filteredEmpty.description' | translate"
        [filteredEmptyActionLabel]="'filters.clearAll' | translate"
        emptyIcon="ri-shield-user-line"
        emptyTestId="vendor-roles-empty"
        [emptyTitle]="'vendorRoles.list.empty.title' | translate"
        [emptyDescription]="'vendorRoles.list.empty.description' | translate"
        [emptyActionLabel]="emptyActionLabel()"
        (retry)="retry()"
        (clearFilters)="clearFilters()"
        (emptyAction)="create()"
      >
        @if (page(); as rolePage) {
          <app-data-table
            [columns]="columns()"
            [data]="rolePage"
            [tableLabel]="'vendorRoles.list.title' | translate"
            (pageChange)="applyPage($event)"
          >
            <ng-template appDataTableCell="name" let-row>
              <bdi dir="auto" class="fw-semibold">{{
                row.name ?? ('vendorRoles.emptyValue' | translate)
              }}</bdi>
            </ng-template>

            <ng-template appDataTableCell="permission_type" let-row>
              <app-status-chip
                [value]="row.permission_type"
                [labelMap]="permissionLabels()"
                [variant]="permissionVariant(row.permission_type)"
              />
            </ng-template>

            <ng-template appDataTableCell="actions" let-row>
              <span class="d-inline-flex align-items-center">
                <button
                  type="button"
                  mat-button
                  class="dot-btn"
                  #rowMenuTrigger="matMenuTrigger"
                  [class.is-open]="rowMenuTrigger.menuOpen"
                  [attr.data-testid]="'vendor-role-row-menu-' + row.id"
                  [attr.aria-label]="'vendorRoles.list.actionsFor' | translate: { name: row.name }"
                  [matMenuTriggerFor]="rowActionsMenu"
                >
                  <i class="ri-more-2-fill" aria-hidden="true"></i>
                </button>
                <mat-menu
                  #rowActionsMenu="matMenu"
                  class="dotMenu two monthMenu"
                  xPosition="before"
                >
                  <a mat-menu-item class="position-relative" [routerLink]="detailLink(row)">
                    <i class="ri-eye-line" aria-hidden="true"></i>
                    <span>{{ 'vendorRoles.actions.view' | translate }}</span>
                  </a>
                  <a
                    *appHasPermission="permissionsMap.update"
                    mat-menu-item
                    class="position-relative"
                    [routerLink]="editLink(row)"
                  >
                    <i class="ri-pencil-line" aria-hidden="true"></i>
                    <span>{{ 'vendorRoles.actions.edit' | translate }}</span>
                  </a>
                  <button
                    *appHasPermission="permissionsMap.destroy"
                    mat-menu-item
                    class="position-relative"
                    type="button"
                    (click)="confirmDelete(row)"
                  >
                    <i class="ri-delete-bin-line" aria-hidden="true"></i>
                    <span>{{ 'vendorRoles.actions.delete' | translate }}</span>
                  </button>
                </mat-menu>
              </span>
            </ng-template>
          </app-data-table>
        }
      </app-list-page>
    </app-entity-card>
  `,
  styleUrl: './vendor-role-list.component.scss',
})
export class VendorRoleListComponent implements OnInit {
  private readonly api = inject(VendorRolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = VENDOR_ROLE_PERMISSIONS;

  private list!: ListPageController<VendorRoleDetail>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery() {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() => vendorRoleColumns(this.i18n));
  readonly permissionLabels = translatedComputed(() => permissionTypeLabels(this.i18n));
  readonly permissionVariant = permissionTypeVariant;

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('vendorRoles.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorRoleDetail>(
      { fetch: (query) => this.api.listRecords(query as Record<string, string | number>) },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/vendor-roles/new']);
  }

  detailLink(row: VendorRoleDetail): (string | number)[] {
    return ['/vendor-roles', row.id];
  }

  editLink(row: VendorRoleDetail): (string | number)[] {
    return ['/vendor-roles', row.id, 'edit'];
  }

  /**
   * A role with assigned staff cannot be deleted (422,
   * `vendoradmin::app.vendor.vendor_roles.cannot-delete-assigned-role`). That
   * is a distinct, expected outcome — not a generic failure — so it gets its
   * own dedicated copy instead of the toast a real error would show.
   */
  confirmDelete(row: VendorRoleDetail): void {
    const data: ConfirmDialogData = {
      title: 'vendorRoles.delete.title',
      body: 'vendorRoles.delete.prompt',
      bodyParams: { name: row.name },
      confirmLabel: 'vendorRoles.actions.delete',
      destructive: true,
    };

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this.api.destroy(row.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('vendorRoles.delete.success');
          this.list.reload();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 422 && (row.admins_count ?? 0) > 0) {
            this.toast.error('vendorRoles.delete.errors.hasAssignedStaff');
            return;
          }
          this.toast.error(apiErrorMessage(error));
        },
      });
  }
}
