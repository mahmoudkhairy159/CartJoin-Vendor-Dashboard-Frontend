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
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListStatus } from '@shared/utils/list-page';
import { VendorAddress } from '../../models/vendor-address.model';
import { VendorAddressesApiService } from '../../services/vendor-addresses-api.service';
import { vendorProfileErrorMessage } from '../../vendor-profile-errors';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import {
  AddressFormDialogComponent,
  AddressFormDialogData,
} from './address-form-dialog.component';

/**
 * A handful of addresses per vendor — small enough that a plain `list()` call
 * with local page state is appropriate (no `ListPageController`/URL-driven
 * query, per the Phase 1 plan). The backend endpoint still paginates
 * (`VendorAddressService::listByVendorAndTenantId()` calls `->paginate()`),
 * so `app-data-table`'s built-in pager is wired up rather than dropped.
 */
@Component({
  selector: 'app-vendor-addresses-tab',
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
  templateUrl: './addresses-tab.component.html',
})
export class AddressesTabComponent {
  private readonly api = inject(VendorAddressesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionKeys = VENDOR_PROFILE_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<VendorAddress> | null>(null);
  readonly errorMessage = signal('errors.generic');
  private readonly pageIndex = signal(1);
  private readonly perPage = signal(10);

  readonly hasItems = computed(() => (this.page()?.items.length ?? 0) > 0);
  readonly total = computed(() => this.page()?.pagination.total ?? null);

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('vendorProfile.addresses.types.legal'),
    2: this.i18n.instant('vendorProfile.addresses.types.warehouse'),
    3: this.i18n.instant('vendorProfile.addresses.types.office'),
    4: this.i18n.instant('vendorProfile.addresses.types.returns'),
  }));

  readonly columns = translatedComputed(() => [
    { key: 'type', header: this.i18n.instant('vendorProfile.addresses.columns.type') },
    { key: 'line1', header: this.i18n.instant('vendorProfile.addresses.columns.address') },
    {
      key: 'postal_code',
      header: this.i18n.instant('vendorProfile.addresses.columns.postalCode'),
    },
    { key: 'phone', header: this.i18n.instant('vendorProfile.addresses.columns.phone') },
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

  edit(address: VendorAddress): void {
    this.openDialog(address);
  }

  confirmDelete(address: VendorAddress): void {
    this.confirm.run(
      {
        title: 'vendorProfile.addresses.delete.title',
        body: 'vendorProfile.addresses.delete.body',
        destructive: true,
      },
      () => this.api.destroy(address.id),
      { success: 'vendorProfile.addresses.delete.success', onSuccess: () => this.reload() },
    );
  }

  private openDialog(address: VendorAddress | null): void {
    this.dialog
      .open<AddressFormDialogComponent, AddressFormDialogData, boolean>(
        AddressFormDialogComponent,
        { data: { address } },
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
