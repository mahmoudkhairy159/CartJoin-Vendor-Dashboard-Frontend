import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListStatus } from '@shared/utils/list-page';
import {
  VendorPayoutAccount,
  VendorPayoutAccountListItem,
} from '../../models/vendor-payout-account.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import { vendorProfileErrorMessage } from '../../vendor-profile-errors';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import {
  PayoutAccountFormDialogComponent,
  PayoutAccountFormDialogData,
} from './payout-account-form-dialog.component';

/** Typically one or two accounts per vendor — a plain `list()` call is appropriate. */
@Component({
  selector: 'app-vendor-payout-accounts-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableComponent,
    DataTableCellDirective,
    EntityCardComponent,
    ListPageComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-accounts-tab.component.html',
})
export class PayoutAccountsTabComponent {
  private readonly api = inject(VendorPayoutAccountsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionKeys = VENDOR_PROFILE_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<VendorPayoutAccountListItem> | null>(null);
  readonly errorMessage = signal('errors.generic');
  /**
   * The row whose full record is being fetched for the edit dialog. Opening an
   * editor now costs a `show` round trip, so the row that is waiting says so
   * rather than the menu appearing to have done nothing.
   */
  readonly loadingRowId = signal<number | null>(null);
  private readonly pageIndex = signal(1);
  private readonly perPage = signal(10);

  readonly hasItems = computed(() => (this.page()?.items.length ?? 0) > 0);
  readonly total = computed(() => this.page()?.pagination.total ?? null);

  readonly verifiedLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('vendorProfile.payoutAccounts.verified'),
    0: this.i18n.instant('vendorProfile.payoutAccounts.unverified'),
  }));

  readonly columns = translatedComputed(() => [
    { key: 'provider', header: this.i18n.instant('vendorProfile.payoutAccounts.columns.provider') },
    {
      key: 'external_account_reference_masked',
      header: this.i18n.instant('vendorProfile.payoutAccounts.columns.reference'),
    },
    {
      key: 'is_verified',
      header: this.i18n.instant('vendorProfile.payoutAccounts.columns.verified'),
    },
    { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' as const },
  ]);

  constructor() {
    this.load();
  }

  reload(): void {
    this.load();
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.pageIndex.set(event.page);
    this.perPage.set(event.per_page);
    this.load();
  }

  create(): void {
    this.openDialog(null);
  }

  /**
   * A list row cannot seed the form. It carries only
   * `external_account_reference_masked` (`****1234`) and the reference is a
   * required field, so editing re-reads the record through `show` — the one
   * response that returns it in full. Without this the dialog opened with an
   * empty required field, and saving either 422'd or, once retyped from the
   * mask, overwrote a real account reference with asterisks.
   */
  edit(account: VendorPayoutAccountListItem): void {
    if (this.loadingRowId() !== null) {
      return;
    }
    this.loadingRowId.set(account.id);

    this.api
      .show(account.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (full) => {
          this.loadingRowId.set(null);
          if (!full) {
            this.toast.error('errors.generic');
            return;
          }
          this.openDialog(full);
        },
        error: (error: ApiError) => {
          this.loadingRowId.set(null);
          this.toast.error(vendorProfileErrorMessage(error));
        },
      });
  }

  confirmDelete(account: VendorPayoutAccountListItem): void {
    this.confirm.run(
      {
        title: 'vendorProfile.payoutAccounts.delete.title',
        body: 'vendorProfile.payoutAccounts.delete.body',
        bodyParams: { provider: account.provider },
        destructive: true,
      },
      () => this.api.destroy(account.id),
      { success: 'vendorProfile.payoutAccounts.delete.success', onSuccess: () => this.reload() },
    );
  }

  private openDialog(account: VendorPayoutAccount | null): void {
    this.dialog
      .open<PayoutAccountFormDialogComponent, PayoutAccountFormDialogData, boolean>(
        PayoutAccountFormDialogComponent,
        { data: { account } },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.reload();
        }
      });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .list({ page: this.pageIndex(), per_page: this.perPage() })
      .pipe(
        tap((page) => {
          if (!page) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.page.set(page);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(vendorProfileErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
