import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, Signal, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { VendorAdminInvite } from '../../models/vendor-admin-invite.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent, DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FilterBarComponent, FilterBarQuery } from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent, StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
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
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  template: `
    <app-entity-card
      [title]="'vendorStaff.invites.list.title' | translate"
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center flex-wrap gap-3">
        <a class="app-link-button" [routerLink]="['/vendor-staff']">
          <i class="ri-arrow-go-back-line" aria-hidden="true"></i>
          {{ 'vendorStaff.invites.backToStaff' | translate }}
        </a>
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

      @if (status() === 'loading' && !page()) {
        <app-loading-block [label]="'vendorStaff.invites.list.loading' | translate" />
      } @else if (status() === 'error' && !page()) {
        <app-error-state
          [title]="'vendorStaff.invites.list.error.title' | translate"
          [message]="errorMessage() | translate"
          [retryLabel]="'actions.retry' | translate"
          (retry)="retry()"
        />
      } @else if (page(); as invitePage) {
        @if (invitePage.items.length > 0) {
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
              <span class="d-inline-flex align-items-center gap-2">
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
        } @else {
          <app-empty-state
            icon="ri-mail-line"
            [title]="'vendorStaff.invites.list.empty.title' | translate"
            [description]="'vendorStaff.invites.list.empty.description' | translate"
          />
        }
      }
    </app-entity-card>
  `,
})
export class VendorAdminInviteListComponent implements OnInit {
  private readonly api = inject(VendorAdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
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
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed<readonly DataTableColumn<VendorAdminInvite>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'email', header: this.i18n.instant('vendorStaff.invites.columns.email') },
    { key: 'status', header: this.i18n.instant('vendorStaff.invites.columns.status') },
    { key: 'expires_at', header: this.i18n.instant('vendorStaff.invites.columns.expiresAt') },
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

  retry(): void {
    this.list.retry();
  }

  openInviteDialog(): void {
    this.dialog
      .open(VendorAdminInviteDialogComponent)
      .afterClosed()
      .subscribe((invited) => {
        if (invited) {
          this.list.reload();
        }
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
