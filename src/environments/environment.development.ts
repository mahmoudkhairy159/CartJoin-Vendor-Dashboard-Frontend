/**
 * Development: the Angular dev server runs on :4200 while the Laravel backend
 * is served remotely, so the API is addressed absolutely and cross-origin. The
 * backend's `config/cors.php` allows this and permits the `Authorization` and
 * `Accept-Language` headers the interceptors add.
 *
 * Swapped in for `environment.ts` via `fileReplacements` in angular.json.
 */
export const environment = {
  apiBaseUrl: 'https://app-cart-join.mahmoud-khairy.com/api/vendor/v1',
  devTools: true as boolean,
  /**
   * Google Maps JavaScript API key for the address location picker.
   *
   * Left blank on purpose - paste your own key here locally; this file is
   * tracked by git, so a key left here is published with the next commit.
   * While it is empty the picker falls back to plain latitude/longitude
   * number inputs, so the form still works.
   */
  googleMapsApiKey: 'AIzaSyDIxwyX6K43EDDo3yYFmFFVG88tqDB_rkc' as string,
} as const;
