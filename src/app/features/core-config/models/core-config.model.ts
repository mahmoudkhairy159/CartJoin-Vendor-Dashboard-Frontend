/**
 * One entry of the vendor-facing storefront config, from
 * `CoreConfigRepository::getWebClientConfigs()`
 * (`Modules/Core/routes/vendor-api.php`: `GET configs`, restricted to the
 * `general` + `contacts` sections only — `CoreConfigController` never calls
 * the admin-only `getConfigs()`). The registry entry's exact extra fields
 * (`type`, `label`, …) are not documented beyond `value`, so this is kept
 * loose rather than guessed.
 */
export interface CoreConfigEntry {
  value: unknown;
  [key: string]: unknown;
}

/** `GET configs` response shape: an object keyed by config key. */
export type CoreConfigMap = Record<string, CoreConfigEntry>;
