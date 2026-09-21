import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorAdminInvite } from '../../models/vendor-admin-invite.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import {
  VENDOR_ADMIN_INVITE_FILTER_SPEC,
  VendorAdminInviteFilters,
} from '../../models/vendor-admin-filters.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VENDOR_STAFF_PERMISSIONS } from '../../vendor-admin.permissions';
import { VendorAdminInviteDialogComponent } from '../vendor-admin-invite-dialog/vendor-admin-invite-dialog.component';

function inviteStatusVariant(status: VendorAdminInvite['status']): StatusChipVariant {
  switch (status) {
    case 'accepted':
      return 'success';
    case 'pending':
      return 'warning';
    case 'revoked':
    case 'expired':
      return 'muted';
  }
}

/**
 * Invite list + create — reachable at `/vendor-staff/invites`. Resend/revoke
 * are row actions, no detail page (the plan explicitly calls one out as
 * unneeded for this sub-resource).
 */
@Component({
  selector: 'app-vendor-admin-invite-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
      [title]="'vendorStaff.invites.list.title' | translate"
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center vendor-admin-invite-list__toolbar">
        <!--
          app-action-button renders its anchor branch when routerLink is set, so
          this stays a real link while picking up the shared toolbar styling —
          instead of app-link-button, a class that only ever existed inside
          another component's encapsulated stylesheet.
        -->
        <app-action-button
          variant="secondary"
          icon="ri-arrow-go-back-line"
          testId="vendor-staff-invites-back"
          [routerLink]="['/vendor-staff']"
        >
          {{ 'vendorStaff.invites.backToStaff' | translate }}
        </app-action-button>
        <app-filter-bar
          [searchLabel]="'nav.searchPlaceholder' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [filters]="filterDefinitions()"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />
        <app-action-button
          *appHasPermission="permissionsMap.create"
          variant="primary"
          icon="ri-mail-send-line"
          testId="invite-vendor-staff"
          (clicked)="openInviteDialog()"
        >
          {{ 'vendorStaff.actions.invite' | translate }}
        </app-action-button>
      </div>

      <app-list-page
        [status]="status()"
        [hasData]="!!page()"
        [hasItems]="(page()?.items?.length ?? 0) > 0"
        [isFiltered]="isFiltered()"
        [loadingLabel]="'vendorStaff.invites.list.loading' | translate"
        [errorTitle]="'vendorStaff.invites.list.error.title' | translate"
        [errorMessage]="errorMessage() | translate"
        [retryLabel]="'actions.retry' | translate"
        filteredEmptyTestId="vendor-staff-invites-filtered-empty"
        [filteredEmptyTitle]="'vendorStaff.invites.list.filteredEmpty.title' | translate"
        [filteredEmptyDescription]="
          'vendorStaff.invites.list.filteredEmpty.description' | translate
        "
        [filteredEmptyActionLabel]="'filters.clearAll' | translate"
        emptyIcon="ri-mail-line"
        emptyTestId="vendor-staff-invites-empty"
        [emptyTitle]="'vendorStaff.invites.list.empty.title' | translate"
        [emptyDescription]="'vendorStaff.invites.list.empty.description' | translate"
        (retry)="retry()"
        (clearFilters)="clearFilters()"
      >
        @if (page(); as invitePage) {
          <app-data-table
            [columns]="columns()"
            [data]="invitePage"
            [tableLabel]="'vendorStaff.invites.list.title' | translate"
            (pageChange)="applyPage($event)"
          >
            <ng-template appDataTableCell="status" let-row>
              <app-status-chip
                [value]="row.status"
                [labelMap]="statusLabels()"
                [variant]="statusVariant(row.status)"
              />
            </ng-template>

            <ng-template appDataTableCell="actions" let-row>
              <span class="d-inline-flex align-items-center vendor-admin-invite-list__row-actions">
                <button
                  *appHasPermission="permissionsMap.create"
                  type="button"
                  mat-button
                  [disabled]="row.status === 'accepted'"
                  (click)="confirmResend(row)"
                >
                  {{ 'vendorStaff.invites.actions.resend' | translate }}
                </button>
                <button
                  *appHasPermission="permissionsMap.destroy"
                  type="button"
                  mat-button
                  [disabled]="row.status !== 'pending'"
                  (click)="confirmRevoke(row)"
                >
                  {{ 'vendorStaff.invites.actions.revoke' | translate }}
                </button>
              </span>
            </ng-template>
          </app-data-table>
        }
      </app-list-page>
    </app-entity-card>
  `,
  styleUrl: './vendor-admin-invite-list.component.scss',
})
export class VendorAdminInviteListComponent implements OnInit {
  private readonly api = inject(VendorAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = VENDOR_STAFF_PERMISSIONS;

  private list!: ListPageController<VendorAdminInvite, VendorAdminInviteFilters>;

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

  readonly columns = translatedComputed<readonly DataTableColumn<VendorAdminInvite>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'email', header: this.i18n.instant('vendorStaff.invites.columns.email') },
    { key: 'status', header: this.i18n.instant('vendorStaff.invites.columns.status') },
    {
      key: 'expires_at',
      header: this.i18n.instant('vendorStaff.invites.columns.expiresAt'),
      // An expiry is the whole point of this column: the backend sends UTC, so
      // it goes through the same formatter every other timestamp in the app
      // uses rather than being printed raw.
      cell: (row) =>
        formatBackendUtcDateTime(
          row.expires_at,
          this.locale,
          'medium',
          this.i18n.instant('vendorStaff.emptyValue'),
        ),
    },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
  ]);

  readonly filterDefinitions = translatedComputed(() => [
    {
      key: 'status',
      label: this.i18n.instant('vendorStaff.invites.filters.status'),
      options: (['pending', 'accepted', 'revoked', 'expired'] as const).map((value) => ({
        value,
        label: this.i18n.instant(`vendorStaff.invites.status.${value}`),
      })),
    },
  ]);

  readonly statusLabels = translatedComputed(() => ({
    pending: this.i18n.instant('vendorStaff.invites.status.pending'),
    accepted: this.i18n.instant('vendorStaff.invites.status.accepted'),
    revoked: this.i18n.instant('vendorStaff.invites.status.revoked'),
    expired: this.i18n.instant('vendorStaff.invites.status.expired'),
  }));

  readonly statusVariant = inviteStatusVariant;

  ngOnInit(): void {
    this.list = new ListPageController<VendorAdminInvite, VendorAdminInviteFilters>(
      { filters: VENDOR_ADMIN_INVITE_FILTER_SPEC, fetch: (query) => this.api.listInvites(query) },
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

  confirmResend(row: VendorAdminInvite): void {
    this.confirm.run(
      {
        title: 'vendorStaff.invites.resend.title',
        body: 'vendorStaff.invites.resend.prompt',
        bodyParams: { email: row.email },
        confirmLabel: 'vendorStaff.invites.actions.resend',
      },
      () => this.api.resendInvite(row.id),
      { success: 'vendorStaff.invites.resend.success', onSuccess: () => this.list.reload() },
    );
  }

  confirmRevoke(row: VendorAdminInvite): void {
    this.confirm.run(
      {
        title: 'vendorStaff.invites.revoke.title',
        body: 'vendorStaff.invites.revoke.prompt',
        bodyParams: { email: row.email },
        confirmLabel: 'vendorStaff.invites.actions.revoke',
        destructive: true,
      },
      () => this.api.revokeInvite(row.id),
      { success: 'vendorStaff.invites.revoke.success', onSuccess: () => this.list.reload() },
    );
  }
}
