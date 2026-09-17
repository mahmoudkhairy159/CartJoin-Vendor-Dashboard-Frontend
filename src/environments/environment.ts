/**
 * Production default: the API is served from the same origin as the built
 * application, so a relative root avoids CORS entirely. The development
 * override lives in `environment.development.ts`.
 *
 * This application is the client for the Laravel `vendor-api` guard only.
 *
 * Unlike the tenant dashboard, there is no build-time `tenantId` here: the
 * active tenant workspace is a per-session choice a vendor admin makes after
 * login (a vendor can be approved to sell on more than one tenant
 * marketplace), not a per-deployment constant. See `core/auth/workspace.store.ts`.
 */
export const environment = {
  apiBaseUrl: '/api/vendor/v1',
  devTools: false as boolean,
  /**
   * Google Maps JavaScript API key for the address location picker.
   * Inject it at build time; never commit a key to this file. While it is
   * empty the picker falls back to plain latitude/longitude number inputs.
   */
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
