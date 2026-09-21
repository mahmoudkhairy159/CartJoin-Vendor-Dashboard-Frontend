import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { VendorProfile } from '../../models/vendor-profile.model';
import { VendorProfileApiService } from '../../services/vendor-profile-api.service';
import { vendorProfileErrorMessage } from '../../vendor-profile-errors';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import { AddressesTabComponent } from '../addresses-tab/addresses-tab.component';
import { DocumentsTabComponent } from '../documents-tab/documents-tab.component';
import { PayoutAccountsTabComponent } from '../payout-accounts-tab/payout-accounts-tab.component';
import { ProfileTabComponent } from '../profile-tab/profile-tab.component';

const TABS: readonly DetailTabDescriptor[] = [
  {
    id: 'profile',
    labelKey: 'vendorProfile.tabs.profile',
    icon: 'ri-store-2-line',
    permission: VENDOR_PROFILE_PERMISSIONS.profileView,
  },
  {
    id: 'addresses',
    labelKey: 'vendorProfile.tabs.addresses',
    icon: 'ri-map-pin-line',
    permission: VENDOR_PROFILE_PERMISSIONS.addressesView,
  },
  {
    id: 'documents',
    labelKey: 'vendorProfile.tabs.documents',
    icon: 'ri-file-list-3-line',
    permission: VENDOR_PROFILE_PERMISSIONS.documentsView,
  },
  {
    id: 'payout-accounts',
    labelKey: 'vendorProfile.tabs.payoutAccounts',
    icon: 'ri-bank-card-line',
    permission: VENDOR_PROFILE_PERMISSIONS.payoutAccountsView,
  },
];

/**
 * Tabbed shell for the vendor's own organization profile and its three
 * sub-resources. Only the profile tab hosts a page-level form with unsaved
 * changes worth guarding — the other three tabs mutate exclusively through
 * dialogs, which own their own submit/cancel lifecycle.
 *
 * Composed as `detail-page` + `detail-header` like the other detail screens in
 * this app, because this *is* a detail screen: the record it details is the
 * vendor's own store. `GET /vendors/me` already returns the store name, logo,
 * slug, account email and active flag; before this they were fetched and
 * dropped, so the vendor's own profile was the one detail page that never
 * showed whose record it was.
 *
 * The header runs its own `show()` rather than reading the profile tab's copy:
 * the tabs are lazily stamped by `mat-tab-group`, so landing on `?tab=documents`
 * never instantiates the profile tab at all. `(saved)` from that tab refreshes
 * the header after an edit, since `PUT /vendors/me` answers a message-only
 * envelope.
 */
@Component({
  selector: 'app-vendor-profile-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    StatusChipComponent,
    AddressesTabComponent,
    DocumentsTabComponent,
    PayoutAccountsTabComponent,
    ProfileTabComponent,
  ],
  template: `
    <app-detail-page
      [status]="status()"
      [loadingLabel]="'vendorProfile.shell.loading' | translate"
      [notFoundTitle]="'vendorProfile.shell.notFound.title' | translate"
      [notFoundDescription]="'vendorProfile.shell.notFound.description' | translate"
      [notFoundActionLabel]="'actions.retry' | translate"
      [errorTitle]="'vendorProfile.shell.error.title' | translate"
      [errorMessage]="errorMessage() | translate"
      [retryLabel]="'actions.retry' | translate"
      (retry)="reload()"
      (notFoundAction)="reload()"
    >
      @if (profile(); as store) {
        <app-detail-header
          detailPageHeader
          data-testid="vendor-profile-header"
          [title]="store.name"
          [subtitle]="store.email"
          [imageUrl]="store.logo_url"
          icon="ri-store-2-line"
        >
          <ng-container detailHeaderChips>
            <app-status-chip
              data-testid="vendor-profile-active-chip"
              [value]="store.is_active ? 1 : 0"
              [labelMap]="activeLabels()"
              [variant]="activeVariant(store.is_active)"
            />
            <app-status-chip
              data-testid="vendor-profile-slug-chip"
              value="slug"
              icon="ri-link"
              variant="neutral"
              [outline]="true"
              [labelMap]="{ slug: store.slug }"
            />
          </ng-container>
        </app-detail-header>
      }

      <app-detail-tabs [tabs]="tabs" testId="vendor-profile-tabs">
        <ng-template appDetailTabContent="profile">
          <app-vendor-profile-tab
            (dirtyChange)="profileDirty.set($event)"
            (saved)="reload()"
          />
        </ng-template>
        <ng-template appDetailTabContent="addresses">
          <app-vendor-addresses-tab />
        </ng-template>
        <ng-template appDetailTabContent="documents">
          <app-vendor-documents-tab />
        </ng-template>
        <ng-template appDetailTabContent="payout-accounts">
          <app-vendor-payout-accounts-tab />
        </ng-template>
      </app-detail-tabs>
    </app-detail-page>
  `,
})
export class VendorProfileShellComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(VendorProfileApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly tabs = TABS;
  readonly profileDirty = signal(false);

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly profile = signal<VendorProfile | null>(null);

  readonly activeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('vendorProfile.shell.active'),
    0: this.i18n.instant('vendorProfile.shell.inactive'),
  }));

  constructor() {
    this.load();
  }

  activeVariant(isActive: boolean): StatusChipVariant {
    return isActive ? 'success' : 'muted';
  }

  reload(): void {
    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.profileDirty();
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .show()
      .pipe(
        tap((profile) => {
          if (!profile) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.profile.set(profile);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(vendorProfileErrorMessage(error));
          this.status.set(error.statusCode === 404 ? 'not-found' : 'error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
