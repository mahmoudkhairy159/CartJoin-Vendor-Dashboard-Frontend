import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Real `vendorPermission:` middleware strings, confirmed by reading the
 * constructors in `Modules/Vendor/App/Http/Controllers/Vendor/*` in the
 * Laravel repo (never inferred from naming conventions elsewhere):
 *
 * - `VendorController` (org profile, `GET`/`PUT /vendors/me`):
 *   `vendorPermission:my-vendor.show` on `show`,
 *   `vendorPermission:my-vendor.update` on `update`.
 * - `VendorAddressController` (`/vendor-addresses`) has **no permission keys
 *   of its own** — it reuses the same two: `my-vendor.show` gates
 *   `index`/`show`, `my-vendor.update` gates `store`/`update`/`destroy`. So
 *   every address action below maps to one of those same two literals.
 * - `VendorDocumentController` (`/vendor-documents`):
 *   `vendorPermission:vendor-documents.show` on `index`/`show`,
 *   `vendorPermission:vendor-documents.create` on `store`. There is no
 *   `.update`/`.destroy` key because the backend has no such routes.
 * - `VendorPayoutAccountController` (`/vendor-payout-accounts`):
 *   `vendorPermission:vendor-payout-accounts.show` on `index`/`show`,
 *   `.create` on `store`, `.update` on `update`, `.destroy` on `destroy`.
 */
export const VENDOR_PROFILE_PERMISSIONS = {
  profileView: 'my-vendor.show',
  profileUpdate: 'my-vendor.update',

  addressesView: 'my-vendor.show',
  addressesCreate: 'my-vendor.update',
  addressesUpdate: 'my-vendor.update',
  addressesDelete: 'my-vendor.update',

  documentsView: 'vendor-documents.show',
  documentsCreate: 'vendor-documents.create',

  payoutAccountsView: 'vendor-payout-accounts.show',
  payoutAccountsCreate: 'vendor-payout-accounts.create',
  payoutAccountsUpdate: 'vendor-payout-accounts.update',
  payoutAccountsDelete: 'vendor-payout-accounts.destroy',
} as const satisfies Record<string, PermissionKey>;
