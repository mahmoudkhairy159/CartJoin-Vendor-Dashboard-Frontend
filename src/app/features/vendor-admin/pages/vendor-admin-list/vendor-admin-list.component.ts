import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorAdminStaff } from '../../models/vendor-admin-staff.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ExportButtonComponent } from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { ImportDialogComponent } from '@shared/components/import-dialog/import-dialog.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { ListQuerySort } from '@shared/utils/list-query';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  VENDOR_ADMIN_FILTER_SPEC,
  VENDOR_ADMIN_SORTABLE_COLUMNS,
  VendorAdminFilters,
} from '../../models/vendor-admin-filters.model';
import { vendorAdminListParams } from '../../services/vendor-admin-query.util';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VENDOR_STAFF_PERMISSIONS } from '../../vendor-admin.permissions';
import { VendorAdminInviteDialogComponent } from '../vendor-admin-invite-dialog/vendor-admin-invite-dialog.component';
import {
  activeStatusLabels,
  activeStatusVariant,
  vendorAdminColumns,
  vendorAdminFilters,
  vendorAdminSortDefinition,
} from '../vendor-admin-views';

@Component({
  selector: 'app-vendor-admin-list',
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
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  template: `
    <app-entity-card
      [title]="
        (isEmbedded ? 'relatedTabs.headings.vendorStaff' : 'vendorStaff.list.title') | translate
      "
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center vendor-admin-list__toolbar">
        <app-filter-bar
          [searchLabel]="'nav.searchPlaceholder' | translate"
          [searchHint]="'vendorStaff.filters.searchHint' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [filters]="filterDefinitions()"
          [initialQuery]="filterQuery()"
          [sortDefinition]="sortDefinition()"
          [sort]="sortState()"
          (queryChange)="applyFilters($event)"
          (sortChange)="applySort($event)"
        />

        @if (!isEmbedded) {
          <app-export-button
            *appHasPermission="permissionsMap.export"
            [api]="exportApi"
            mode="sync"
            filenamePrefix="vendor-staff"
            resourceKey="vendorStaff"
          />

          <app-action-button
            *appHasPermission="permissionsMap.import"
            variant="secondary"
            icon="ri-upload-2-line"
            testId="import-vendor-staff"
            (clicked)="openImportDialog()"
          >
            {{ 'export.import.title' | translate }}
          </app-action-button>

          <app-action-button
            *appHasPermission="permissionsMap.create"
            variant="secondary"
            icon="ri-mail-send-line"
            testId="invite-vendor-staff"
            (clicked)="openInviteDialog()"
          >
            {{ 'vendorStaff.actions.invite' | translate }}
          </app-action-button>

          <app-action-button
            *appHasPermission="permissionsMap.create"
            variant="primary"
            icon="ri-add-fill"
            testId="create-vendor-staff"
            (clicked)="create()"
          >
            {{ 'vendorStaff.actions.create' | translate }}
          </app-action-button>
        }
      </div>

      @if (status() === 'loading' && !page()) {
        <app-loading-block kind="table-row" [label]="'vendorStaff.list.loading' | translate" />
      } @else if (status() === 'error' && !page()) {
        <app-error-state
          [title]="'vendorStaff.list.error.title' | translate"
          [message]="errorMessage() | translate"
          [retryLabel]="'actions.retry' | translate"
          (retry)="retry()"
        />
      } @else if (page(); as staffPage) {
        <!--
          The body needs a __body class for the shared dim-while-refetching
          rule in _list-toolbar.scss, which matches
          [class*='__body'].is-refreshing — without one, is-refreshing landed
          on an element no rule selected and a refetch gave no feedback.
        -->
        <div
          class="vendor-admin-list__body"
          [class.is-refreshing]="status() === 'loading'"
          [attr.aria-busy]="status() === 'loading' ? 'true' : null"
        >
          @if (staffPage.items.length > 0) {
            <app-data-table
              [columns]="columns()"
              [data]="staffPage"
              [tableLabel]="'vendorStaff.list.title' | translate"
              [sortableColumns]="sortableColumns"
              [sort]="sortState()"
              (pageChange)="applyPage($event)"
              (sortChange)="applySort($event)"
            >
              <ng-template appDataTableCell="name" let-row>
                <bdi dir="auto" class="fw-semibold">{{
                  row.name ?? ('vendorStaff.emptyValue' | translate)
                }}</bdi>
              </ng-template>

              <ng-template appDataTableCell="is_active" let-row>
                <app-status-chip enumName="Boolean"
                  [value]="row.is_active ? 1 : 0"
                  [labelMap]="statusLabels()"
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
                    [attr.data-testid]="'vendor-staff-row-menu-' + row.id"
                    [attr.aria-label]="
                      'vendorStaff.list.actionsFor' | translate: { name: row.name ?? row.id }
                    "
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
                      <span>{{ 'vendorStaff.actions.view' | translate }}</span>
                    </a>
                    <a
                      *appHasPermission="permissionsMap.update"
                      mat-menu-item
                      class="position-relative"
                      [routerLink]="editLink(row)"
                    >
                      <i class="ri-pencil-line" aria-hidden="true"></i>
                      <span>{{ 'vendorStaff.actions.edit' | translate }}</span>
                    </a>
                    <button
                      *appHasPermission="permissionsMap.update"
                      mat-menu-item
                      class="position-relative"
                      type="button"
                      (click)="confirmToggleActive(row)"
                    >
                      <i class="ri-toggle-line" aria-hidden="true"></i>
                      <span>{{
                        (row.is_active
                          ? 'vendorStaff.actions.deactivate'
                          : 'vendorStaff.actions.activate'
                        ) | translate
                      }}</span>
                    </button>
                    <button
                      *appHasPermission="permissionsMap.destroy"
                      mat-menu-item
                      class="position-relative"
                      type="button"
                      (click)="confirmDelete(row)"
                    >
                      <i class="ri-delete-bin-line" aria-hidden="true"></i>
                      <span>{{ 'vendorStaff.actions.delete' | translate }}</span>
                    </button>
                  </mat-menu>
                </span>
              </ng-template>
            </app-data-table>
          } @else if (isFiltered()) {
            <app-empty-state
              icon="ri-filter-off-line"
              [title]="'vendorStaff.list.filteredEmpty.title' | translate"
              [description]="'vendorStaff.list.filteredEmpty.description' | translate"
              [actionLabel]="'filters.clearAll' | translate"
              (action)="clearFilters()"
            />
          } @else {
            <app-empty-state
              icon="ri-team-line"
              [title]="'vendorStaff.list.empty.title' | translate"
              [description]="'vendorStaff.list.empty.description' | translate"
              [actionLabel]="emptyActionLabel()"
              (action)="create()"
            />
          }
        </div>
      }
    </app-entity-card>
  `,
  styleUrl: './vendor-admin-list.component.scss',
})
export class VendorAdminListComponent implements OnInit {
  /**
   * Lets a role-detail page embed this list scoped to itself — the role page's
   * Staff tab provides `{ roleId }`, which lands in `ListPageController`'s
   * `fixedFilters` and is re-applied over the URL query on every request, so a
   * hand-written `?roleId=` cannot widen it.
   */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  readonly isEmbedded = Boolean(this.relatedScope);

  private readonly api = inject(VendorAdminsApiService);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = VENDOR_STAFF_PERMISSIONS;

  private list!: ListPageController<VendorAdminStaff, VendorAdminFilters>;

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
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get sortState() {
    return this.list.sortState;
  }

  readonly sortableColumns = VENDOR_ADMIN_SORTABLE_COLUMNS;
  readonly columns = translatedComputed(() => vendorAdminColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() =>
    vendorAdminFilters(this.i18n, { role: (query) => this.rolesApi.listDropdown(query.search) }),
  );
  readonly sortDefinition = translatedComputed(() => vendorAdminSortDefinition(this.i18n));
  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));
  readonly statusVariant = activeStatusVariant;

  /**
   * `VendorAdminController::exportVendorAdmins` calls `handleExport()`, which
   * streams the workbook straight back (`JsonResponse|BinaryFileResponse`) —
   * there is no `job_id`/status polling and no `export/{job}/status` or
   * `export/{job}/download` route on `Modules/VendorAdmin/routes/vendor-api.php`.
   * This is the platform's **synchronous** export pattern (see
   * `SyncExportButtonApi`), not the async job-dispatch one; wiring it through
   * `start`/`status`/`download` would throw when the response is parsed as a
   * job dispatch.
   */
  readonly exportApi = {
    download: () => this.api.downloadSyncExport(vendorAdminListParams(this.list.query())),
  };

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, this.permissionsMap.create)
      ? this.i18n.instant('vendorStaff.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.list = new ListPageController<VendorAdminStaff, VendorAdminFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: VENDOR_ADMIN_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applySort(sort: ListQuerySort | null): void {
    this.list.applySort(sort);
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
    void this.router.navigate(['/vendor-staff/new']);
  }

  detailLink(row: VendorAdminStaff): (string | number)[] {
    return ['/vendor-staff', row.id];
  }

  editLink(row: VendorAdminStaff): (string | number)[] {
    return ['/vendor-staff', row.id, 'edit'];
  }

  openInviteDialog(): void {
    this.dialog
      .open(VendorAdminInviteDialogComponent)
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (invited) => {
          if (invited) {
            this.list.reload();
          }
        },
        error: () => undefined,
      });
  }

  openImportDialog(): void {
    this.dialog.open(ImportDialogComponent, {
      data: {
        api: this.api,
        titleKey: 'vendorStaff.import.title',
        resourceKey: 'vendorStaff',
        // `VendorAdminService::validateImport()` runs synchronously and never
        // returns a job to poll — see `VendorAdminsApiService`'s doc comment.
        hideValidate: true,
      },
      autoFocus: false,
    });
  }

  confirmToggleActive(row: VendorAdminStaff): void {
    this.confirm.run(
      {
        title: row.is_active ? 'vendorStaff.deactivate.title' : 'vendorStaff.activate.title',
        body: row.is_active ? 'vendorStaff.deactivate.prompt' : 'vendorStaff.activate.prompt',
        bodyParams: { name: row.name ?? `#${row.id}` },
        confirmLabel: row.is_active
          ? 'vendorStaff.actions.deactivate'
          : 'vendorStaff.actions.activate',
      },
      () => this.api.toggleActive(row.id),
      {
        success: row.is_active ? 'vendorStaff.deactivate.success' : 'vendorStaff.activate.success',
        onSuccess: () => this.list.reload(),
      },
    );
  }

  confirmDelete(row: VendorAdminStaff): void {
    this.confirm.run(
      {
        title: 'vendorStaff.delete.title',
        body: 'vendorStaff.delete.prompt',
        bodyParams: { name: row.name ?? `#${row.id}` },
        confirmLabel: 'vendorStaff.actions.delete',
        destructive: true,
      },
      () => this.api.destroy(row.id),
      {
        success: 'vendorStaff.delete.success',
        onSuccess: () => this.list.reload(),
      },
    );
  }
}
