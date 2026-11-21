import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Laravel's `url` rule, which is what `UpdateVendorRequest` puts on `website`
 * (`['nullable', 'string', 'max:255', 'url']`).
 *
 * That rule is not "looks vaguely like a domain" — it requires a parseable URL
 * *with a scheme*, so `example.com` fails it. Before this the field had a
 * max-length and nothing else, and the only way to learn the rule existed was
 * to save and read the 422 back. Blank stays valid (`nullable`).
 *
 * Restricted to `http`/`https` on purpose: Laravel's rule accepts any scheme
 * `filter_var` does, but a store website that is `mailto:`, `javascript:` or
 * `file:` is never what the vendor meant, and the value is rendered as a link.
 */
const ALLOWED_PROTOCOLS = ['http:', 'https:'];

export function httpUrlValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();

    if (value === '') {
      return null;
    }

    return isHttpUrl(value) ? null : { url: true };
  };
}

export function isHttpUrl(value: string): boolean {
  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  // `new URL('https://')` throws, but `new URL('https://?x')` does not — a
  // scheme with no host still parses on some engines, so check the host too.
  return ALLOWED_PROTOCOLS.includes(parsed.protocol) && parsed.hostname !== '';
}
