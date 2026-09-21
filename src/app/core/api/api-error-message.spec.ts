import { ApiError } from '@core/models/api-error.model';

import { apiErrorMessage } from './api-error-message';

const error = (statusCode: number, message = ''): ApiError => ({ statusCode, message });

describe('apiErrorMessage', () => {
  it('shows a record-specific 404 in the backend’s own words', () => {
    expect(apiErrorMessage(error(404, 'Vendor payout account not found.'))).toBe(
      'Vendor payout account not found.',
    );
  });

  /**
   * `ResolveVendorTenantMiddleware` answers 404 `"Route not found"` when the
   * vendor is not an approved vendor of the requested tenant. That string
   * describes the platform's anti-enumeration choice, not the reader's
   * situation, and no amount of retrying fixes it.
   */
  it('explains a rejected workspace rather than repeating "Route not found"', () => {
    expect(apiErrorMessage(error(404, 'Route not found'))).toBe('errors.workspaceScope');
    expect(apiErrorMessage(error(404, '  ROUTE NOT FOUND  '))).toBe('errors.workspaceScope');
  });

  it('recognises the Arabic rendering of the same rejection', () => {
    expect(apiErrorMessage(error(404, 'المسار غير موجود'))).toBe('errors.workspaceScope');
  });

  it('names a permissions refusal instead of the bare "Unauthorized"', () => {
    expect(apiErrorMessage(error(403, 'Unauthorized'))).toBe('errors.forbidden.toast');
  });

  it('prefers the app’s own copy over the 5xx boilerplate', () => {
    expect(apiErrorMessage(error(500, 'Something went wrong'))).toBe('errors.server');
    expect(apiErrorMessage(error(503, 'Service Unavailable'))).toBe('errors.server');
  });

  it('says so when there was no response at all', () => {
    expect(apiErrorMessage(error(0, ''))).toBe('errors.offline');
  });

  it('routes a throttle to the throttle copy', () => {
    expect(apiErrorMessage(error(429, 'Too Many Attempts.'))).toBe('errors.throttled');
  });

  it('falls back when the backend sent no message', () => {
    expect(apiErrorMessage(error(400, ''))).toBe('errors.generic');
    expect(apiErrorMessage(error(400, ''), 'products.detail.loadFailed')).toBe(
      'products.detail.loadFailed',
    );
  });

  it('passes a 422 message through — the form layer owns field mapping', () => {
    expect(apiErrorMessage(error(422, 'Validation Error, Please check your input'))).toBe(
      'Validation Error, Please check your input',
    );
  });
});
