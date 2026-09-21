import { ApiError } from '@core/models/api-error.model';

/**
 * Turns a failed read on the vendor-profile surface into something worth
 * putting on screen.
 *
 * Echoing `error.message` — which is what every tab here used to do — is right
 * for the record-specific 404s (`"Vendor payout account not found."`,
 * `"Vendor document not found."`) and wrong for everything else the
 * vendor-guard endpoints emit:
 *
 * - **403** is a bare `"Unauthorized"` from `vendorPermission`. To a store
 *   owner that reads as "you have been signed out", and the retry button
 *   beside it cannot help. Named as a permissions problem instead.
 * - **404 with `"Route not found"`** is `ResolveVendorTenantMiddleware`
 *   rejecting the `X-Tenant-ID` workspace — the vendor is not an approved
 *   vendor of the tenant they are pointed at. "Route not found" describes the
 *   platform's anti-enumeration choice, not the reader's situation.
 * - **5xx** is `internalServerErrorResponse`'s `"Something went wrong"`, plus
 *   the raw exception text in `errors[0]`. The generic server copy is no worse
 *   and does not leak internals.
 * - **0** is no response at all; "Something went wrong" is not what an offline
 *   browser should say.
 *
 * `errors.*` keys resolve through the app catalogue; a passed-through backend
 * message survives `I18nService.instant` unchanged.
 */
export function vendorProfileErrorMessage(error: ApiError): string {
  if (error.statusCode === 403) {
    return 'vendorProfile.errors.forbidden';
  }
  if (error.statusCode === 0) {
    return 'errors.offline';
  }
  if (error.statusCode >= 500) {
    return 'errors.server';
  }
  if (error.statusCode === 404 && isTenantScopeRejection(error.message)) {
    return 'vendorProfile.errors.workspaceScope';
  }
  return error.message || 'errors.generic';
}

/**
 * `TenantNotResolvable` / `TenantContextMissing` render
 * `basemodule::app.route-not-found`. Matched on the English and Arabic strings
 * rather than on the status alone, because the record-level 404s share it and
 * their messages *are* worth showing.
 */
function isTenantScopeRejection(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return normalized === 'route not found' || normalized === 'المسار غير موجود';
}
