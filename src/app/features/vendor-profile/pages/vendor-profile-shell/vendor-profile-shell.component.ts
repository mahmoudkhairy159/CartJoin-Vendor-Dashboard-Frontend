import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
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
 */
@Component({
  selector: 'app-vendor-profile-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DetailTabsComponent,
    DetailTabContentDirective,
    AddressesTabComponent,
    DocumentsTabComponent,
    PayoutAccountsTabComponent,
    ProfileTabComponent,
  ],
  template: `
    <app-detail-tabs [tabs]="tabs" testId="vendor-profile-tabs">
      <ng-template appDetailTabContent="profile">
        <app-vendor-profile-tab (dirtyChange)="profileDirty.set($event)" />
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
  `,
})
export class VendorProfileShellComponent implements CanLeaveWithUnsavedChanges {
  readonly tabs = TABS;
  readonly profileDirty = signal(false);

  hasUnsavedChanges(): boolean {
    return this.profileDirty();
  }
}
