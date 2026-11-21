import { ApiError } from '@core/models/api-error.model';

/**
 * Turns a failed request into something worth putting on screen.
 *
 * `error.message ?? 'errors.generic'` — which is what ~34 call sites across
 * the app were each writing out by hand — is right for the record-specific
 * 404s (`"Vendor payout account not found."`, `"Product not found."`) and
 * wrong for every other shape the platform emits:
 *
 * - **403** is a bare `"Unauthorized"` from `vendorPermission`. To a store
 *   owner that reads as "you have been signed out", and the retry button
 *   beside it cannot help.
 * - **404 with `"Route not found"`** is `ResolveVendorTenantMiddleware`
 *   rejecting the `X-Tenant-ID` workspace — the vendor is not an approved
 *   vendor of the tenant they are pointed at. That string describes the
 *   platform's anti-enumeration choice (CLAUDE.md hard rule 3), not the
 *   reader's situation, and "try again" will never fix it.
 * - **5xx** is `internalServerErrorResponse`'s `"Something went wrong"` with
 *   the raw exception text in `errors[0]`. The app's own server copy is no
 *   less informative and does not leak internals.
 * - **0** is no response at all; "Something went wrong" is not what an
 *   offline browser should say.
 * - **429** is handled by `createAsyncFormSubmit`, which owns the cooldown —
 *   it is passed through here rather than duplicated.
 *
 * Returns an i18n key, or the backend's own message when that message is the
 * most specific thing available. Both survive `I18nService.instant`, which
 * passes unknown keys through unchanged.
 *
 * @see createAsyncFormSubmit for the *form submit* equivalent — `fail()`
 * already applies this precedence to a submit and additionally maps 422 field
 * errors onto controls. Use this helper for reads (a list or detail load) and
 * for `toast.error`, where there is no form to map onto.
 */
/**
 * Deliberately looser than {@link ApiError}: several 422 handlers narrow the
 * error they catch to `{ statusCode, message? }`, and an envelope with no
 * `message` at all is a real shape (`errorResponse` drops an empty one).
 */
export type ApiErrorLike = Pick<ApiError, 'statusCode'> & { message?: string };

export function apiErrorMessage(
  error: ApiErrorLike | null | undefined,
  fallback = 'errors.generic',
): string {
  if (!error) {
    return fallback;
  }
  if (error.statusCode === 403) {
    return 'errors.forbidden.toast';
  }
  if (error.statusCode === 0) {
    return 'errors.offline';
  }
  if (error.statusCode === 429) {
    return 'errors.throttled';
  }
  if (error.statusCode >= 500) {
    return 'errors.server';
  }
  if (error.statusCode === 404 && isTenantScopeRejection(error.message ?? '')) {
    return 'errors.workspaceScope';
  }
  return error.message || fallback;
}

/**
 * `TenantNotResolvable` / `TenantContextMissing` render
 * `basemodule::app.route-not-found`. Matched on the rendered string in both
 * shipped locales rather than on the status alone, because the record-level
 * 404s share that status and their messages *are* worth showing.
 */
function isTenantScopeRejection(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return normalized === 'route not found' || normalized === 'المسار غير موجود';
}
